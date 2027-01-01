"""Place each city on the model map, in the flat units the page draws.

One map unit is 100 km. The coast comes from data/map.json in longitude and latitude. Each city
comes from `location` in settings.json. Cities that stand closer than a tower's width are pushed
apart, and a city whose tower would hang over the sea is nudged inland.
"""

import math

from builder.inputs import read, require

# Albers equal-area cone over the lower 48, in units of 100 km.
PARALLELS = (29.5, 45.5)
ORIGIN = (-96.0, 38.0)
EARTH = 63.71
# Every result is rounded to this many decimals before and after the spreading, so that a last-bit
# difference in the trigonometry on another machine can't change the file.
WORKING = 6
PUBLISHED = 2
# A tower is 0.8 wide. Two towers stand clear of each other when their centers are at least
# TOWER + MARGIN apart along one axis, as published. The spreading aims a little past that, so that
# rounding to PUBLISHED decimals can't bring a pair back inside it.
TOWER = 0.8
MARGIN = 0.05
CLEAR = TOWER + MARGIN
GAP = CLEAR + 0.02
# A tower's corners, this far from its center, must be on land.
REACH = 0.42
PASSES = 900
NUDGE = 0.02
# Cities must lie inside these longitudes and latitudes: the lower 48 states.
LAND_BOUNDS = ((-125.0, -66.0), (24.0, 50.0))


def published(point):
    # Adding 0.0 turns -0.0 into 0.0.
    return [round(value, PUBLISHED) + 0.0 for value in point]


def projection():
    south, north = (math.radians(value) for value in PARALLELS)
    meridian, parallel = (math.radians(value) for value in ORIGIN)
    cone = (math.sin(south) + math.sin(north)) / 2
    constant = math.cos(south) ** 2 + 2 * cone * math.sin(south)

    def radius(latitude):
        return EARTH * math.sqrt(constant - 2 * cone * math.sin(latitude)) / cone

    def project(point):
        longitude, latitude = point
        angle = cone * (math.radians(longitude) - meridian)
        distance = radius(math.radians(latitude))
        return [
            round(distance * math.sin(angle), WORKING),
            round(radius(parallel) - distance * math.cos(angle), WORKING),
        ]

    return project


def on_land(outline, x, y):
    inside = False
    for (x1, y1), (x2, y2) in zip(outline, outline[1:] + outline[:1], strict=True):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def keeps_tower_on_land(outline, x, y):
    return all(on_land(outline, x + u * REACH, y + v * REACH) for u in (-1, 1) for v in (-1, 1))


def distance(a, b):
    # Only operations that every platform rounds the same way.
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2)


def clear_of(first, second, gap):
    return max(abs(first[0] - second[0]), abs(first[1] - second[1])) >= gap


def spread(places, outline, inland):
    """Moves places in the order given. Repeated passes settle the same way every time."""
    for _ in range(PASSES):
        for index, first in enumerate(places):
            for second in places[index + 1 :]:
                if clear_of(first, second, GAP):
                    continue
                # Push apart along the axis where the towers overlap least.
                axis = 0 if abs(second[0] - first[0]) >= abs(second[1] - first[1]) else 1
                delta = second[axis] - first[axis]
                shift = (GAP - abs(delta)) / 2 * (1 if delta >= 0 else -1)
                first[axis] -= shift
                second[axis] += shift
        for index, place in enumerate(places):
            if keeps_tower_on_land(outline, *place):
                continue
            target = inland[index]
            gap = distance(place, target) or 1
            for axis in (0, 1):
                place[axis] += (target[axis] - place[axis]) / gap * NUDGE


def build(settings):
    shapes = read("map")
    project = projection()
    outline = [project(point) for point in shapes["outline"]]
    require(len(outline) > 2, "map.json: the outline needs at least 3 points")
    islands = [[project(point) for point in ring] for ring in shapes["islands"]]
    require(all(len(ring) > 2 for ring in islands), "map.json: every island needs 3 points")
    unknown = shapes["inland"].keys() - settings.keys()
    require(not unknown, f"map.json: unknown city {sorted(unknown)}")

    for city, config in settings.items():
        require("location" in config, f"settings.json: {city} has no location")
        longitude, latitude = config["location"]
        (west, east), (south, north) = LAND_BOUNDS
        require(
            west < longitude < east and south < latitude < north,
            f"settings.json: {city} is outside the lower 48",
        )
    places = [project(config["location"]) for config in settings.values()]
    middle = [0.0, 0.0]
    inland = [
        project(shapes["inland"][city]) if city in shapes["inland"] else middle for city in settings
    ]
    spread(places, outline, inland)
    return {
        "outline": [published(point) for point in outline],
        "islands": [[published(point) for point in ring] for ring in islands],
        "cities": {city: published(place) for city, place in zip(settings, places, strict=True)},
    }
