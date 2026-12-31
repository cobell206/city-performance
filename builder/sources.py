"""Resolve shared citations and city links into the page's indexed source registry."""

import re
from urllib.parse import urlparse

from builder.inputs import read, require

TOPICS = {
    "budget": "total revenue debt type changes who compare",
    "nonprofits": "total purpose orgs org paid salary",
    "homelessness": "total inout leaving who beds funding compare",
    "schools": "total scores subject lowincome spending spendtime poverty compare",
    "costs": "total services schools pay transit workers compare",
    "crime": "total bycrime rates officers compare",
    "jail": "total rate compare",
    "compare": (
        "budget.total budget.type homelessness.total homelessness.leaving schools.scores "
        "schools.spending schools.poverty schools.table costs.school costs.bus costs.train "
        "costs.pay crime.total crime.type crime.officers jail.total"
    ),
    "ny.budget": "total flow agency type changes",
    "ny.nonprofits": (
        "total purpose orgs org org.money org.where org.pay org.contractors org.paidby salary"
    ),
    "ny.homelessness": "total population flow address asylum cost growth price borough",
    "ny.costs": "total services schools childhood jail cash ferry",
    "ny.crime": "total bycrime arrests calls",
    "ny.rearrests": "court total noopen within decision share record new judges alljudges effect",
}
VALID = {"mayors"} | {f"{topic}.{key}" for topic, keys in TOPICS.items() for key in keys.split()}


def clean_text(value):
    return isinstance(value, str) and not re.search(r"[\x00-\x1f\x7f]", value)


def registry_rows(registry):
    rows = []
    seen = set()
    for key, source in registry.items():
        for field in ("name", "by", "url"):
            value = source.get(field)
            require(clean_text(value) and value.strip(), f"sources.json: {key} invalid {field}")
        url = source["url"]
        parsed = urlparse(url.replace("{ein}", "000000000"))
        require(
            parsed.scheme == "https" and "." in parsed.netloc and not re.search(r"\s", url),
            f"sources.json: {key} malformed HTTPS URL {url}",
        )
        identity = (source["name"].strip(), source["by"].strip(), url)
        require(identity not in seen, f"sources.json: duplicate source {key}")
        seen.add(identity)
        rows.append([*identity, *([1] if source.get("unchecked") else [])])
    return rows


def validate_section(key, section, registry, city):
    label = f"sources.json: {city} {key}"
    require(
        key in VALID or re.fullmatch(r"ny\.(costs|crime)\.[a-z0-9]+", key),
        f"{label}: unknown section",
    )
    require(isinstance(section, dict), f"{label}: expected an object")
    for field, entries in section.items():
        require(
            field in ("data", "more", "drop") and isinstance(entries, list) and entries,
            f"{label}: invalid {field} list",
        )
        for entry in entries:
            if field == "drop":
                require(entry in registry, f"{label}: unknown exclusion {entry}")
            else:
                require(
                    isinstance(entry, dict) and entry.get("ref") in registry,
                    f"{label}: unknown source {entry}",
                )
                require(
                    entry.get("covers") is None or clean_text(entry["covers"]),
                    f"{label}: invalid coverage",
                )


def total_section(key):
    parts = key.split(".")
    if key == "mayors" or parts[-1] == "compare" or parts[0] == "compare":
        return None
    return ".".join(parts[:2] if parts[0] == "ny" else parts[:1]) + ".total"


def resolve_section(key, local, shared, registry, indexes):
    section = local.get(key, {})
    data = []
    adjustments = []
    for entry in shared.get(key, []):
        ref = entry["ref"]
        if ref not in section.get("drop", []):
            target = adjustments if ref in {"cpi", "pop", "prices"} else data
            target.append(entry)
    for entry in section.get("data", []):
        target = adjustments if "Consumer Price" in registry[entry["ref"]]["name"] else data
        target.append(entry)
    links = []
    seen = set()
    for entry in data + adjustments:
        index = indexes[entry["ref"]]
        if index not in seen:
            links.append([index, entry["covers"]] if entry.get("covers") else index)
            seen.add(index)
    more = section.get("more", local.get(total_section(key), {}).get("more", []))
    extra = [indexes[entry["ref"]] for entry in more if indexes[entry["ref"]] not in seen]
    return [links, list(dict.fromkeys(extra))] if extra else [links]


def build(settings):
    data = read("sources")
    registry = data["registry"]
    shared = data["shared"]
    cities = data["cities"]
    require(cities.keys() == settings.keys(), "sources.json: city IDs must match settings.json")
    rows = registry_rows(registry)
    indexes = {key: index for index, key in enumerate(registry)}
    for key, entries in shared.items():
        validate_section(key, {"data": entries}, registry, "_")
    defaults = {key: resolve_section(key, {}, shared, registry, indexes) for key in shared}
    result = {"_": defaults}
    for city, local in cities.items():
        for key, section in local.items():
            validate_section(key, section, registry, city)
        resolved = {
            key: resolve_section(key, local, shared, registry, indexes)
            for key in dict.fromkeys([*shared, *local])
        }
        result[city] = {key: value for key, value in resolved.items() if value != defaults.get(key)}
    return {"r": rows, "c": result}
