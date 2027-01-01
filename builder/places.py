"""Place square towers on the published coastline. One mainland unit is 100 km."""

import math
from functools import cache
from itertools import combinations, product

from builder.inputs import read, require

EARTH = 63.71
WORKING = 6
PUBLISHED = 2
TOWER = 0.55
CLEAR = round(TOWER + 0.05, 2)
# Work in whole kilometres so spacing survives rounding in the published file.
GAP = round(CLEAR * 100)
REACH = TOWER / 2
LIMIT = 89
GRID = GAP // 4
KEEP = 300
LEADER_GAP = 25
LEADER_WEIGHT = 8
NEIGHBOR = 140


def published(point):
    # Adding 0.0 turns -0.0 into 0.0.
    return [round(value, PUBLISHED) + 0.0 for value in point]


def projection(origin=(-96, 38), parallels=(29.5, 45.5), scale=1, offset=(0, 0)):
    south, north = (math.radians(value) for value in parallels)
    meridian, parallel = (math.radians(value) for value in origin)
    cone = (math.sin(south) + math.sin(north)) / 2
    constant = math.cos(south) ** 2 + 2 * cone * math.sin(south)

    def radius(latitude):
        return EARTH * math.sqrt(constant - 2 * cone * math.sin(latitude)) / cone

    def project(point):
        longitude, latitude = point
        angle = cone * (math.radians(longitude) - meridian)
        distance = radius(math.radians(latitude))
        return [
            round(offset[0] + scale * distance * math.sin(angle), WORKING),
            round(offset[1] + scale * (radius(parallel) - distance * math.cos(angle)), WORKING),
        ]

    return project


def on_land(outline, x, y):
    inside = False
    for (x1, y1), (x2, y2) in zip(outline, outline[1:] + outline[:1], strict=True):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def footprint(outline, center):
    """Test nearby squares against the coast, including bays between the corners."""
    # Only edges within reach of the square or on its ray to the east can matter.
    cx, cy = center
    reach = LIMIT / 100 + REACH + 0.01
    edges = []
    for (x, y), (u, v) in zip(outline, outline[1:] + outline[:1], strict=True):
        if max(y, v) < cy - reach or min(y, v) > cy + reach or max(x, u) < cx - reach:
            continue
        if y > v:
            x, y, u, v = u, v, x, y
        edges.append((x, y, u, v, (u - x) / (v - y) if v != y else 0))

    def fits(point):
        a, b = point
        left, right = a / 100 - REACH, a / 100 + REACH
        bottom, top = b / 100 - REACH, b / 100 + REACH
        inside = False
        for x, y, u, v, slope in edges:
            if v < bottom or y > top:
                continue
            if y <= bottom < v and x + (bottom - y) * slope > left:
                inside = not inside
            first = x if y >= bottom else x + (bottom - y) * slope
            last = u if v <= top else x + (top - y) * slope
            if min(first, last) <= right and max(first, last) >= left:
                return False
        return inside

    return fits


def near(a, b, gap):
    return abs(a[0] - b[0]) < gap and abs(a[1] - b[1]) < gap


def candidates(start, fits, anchor):
    # Try the exact spot and a common grid, fine enough for four steps per tower.
    def grid(step, radius=LIMIT):
        axes = [
            range(x // step * step - radius // step * step, x + radius + 1, step) for x in start
        ]
        return [p for p in product(*axes) if math.dist(start, p) <= LIMIT and fits(p)]

    points = [start] if fits(start) else []
    points.extend(grid(GRID))
    # A large coastal city can fit closer to the shore between grid lines.
    if anchor and points and start not in points:
        radius = math.ceil(min(math.dist(start, point) for point in points))
        points.append(min(grid(1, radius), key=lambda point: math.dist(start, point)))
    # A small island can fall between grid lines.
    return points or grid(1)


def direction(first, second):
    """East and north differences in degrees of latitude."""
    x, y = first["location"]
    u, v = second["location"]
    return round((x - u) * math.cos(math.radians((y + v) / 2)), WORKING), round(y - v, WORKING)


def cluster(ids, starts, fits, settings):
    # Settings are in population order. Anchor the largest city first.
    leader = ids[0]
    if len(ids) == 1 and fits[leader](starts[leader]):
        return {leader: starts[leader]}

    def location(city, axis):
        return settings[city]["location"][axis]

    choices = {}
    costs = {}
    for city in ids:
        start = starts[city]
        points = candidates(start, fits[city], city == leader)
        # A second grid staggered by one kilometre per city permits almost
        # aligned towers to keep their geographic order even in tight groups.
        dx, dy = (
            sorted(ids, key=lambda c: location(c, axis)).index(city) - len(ids) // 2
            for axis in (0, 1)
        )
        shifted = {(x + dx, y + dy) for x, y in points if (x, y) != start}
        points.extend(p for p in shifted if math.dist(start, p) <= LIMIT and fits[city](p))
        choices[city] = sorted(set(points), key=lambda p: (math.dist(start, p), p))
        weight = LEADER_WEIGHT if city == leader else 1
        costs[city] = [math.dist(start, p) * weight for p in choices[city]]

    # One bit per candidate, nearest first. Intersecting masks checks all
    # remaining cities before keeping a partial layout.
    @cache
    def between(city, axis, low, high):
        return sum(1 << n for n, p in enumerate(choices[city]) if low <= p[axis] <= high)

    @cache
    def compatible(city, index, other):
        point = choices[city][index]
        x, y = point
        valid = ~(
            between(other, 0, x - GAP + 1, x + GAP - 1)
            & between(other, 1, y - GAP + 1, y + GAP - 1)
        )
        delta = direction(settings[city], settings[other])
        for axis, value in enumerate(point):
            offset, across = delta[axis], delta[1 - axis]
            # Keep any clear separation (5 km) and both sides of a diagonal.
            if 111 * abs(offset) >= 5 or 2 * abs(offset) > abs(across):
                gap = LEADER_GAP if city == leader and abs(offset) > abs(across) else 1
                if offset > 0:
                    valid &= between(other, axis, -math.inf, value - gap)
                else:
                    valid &= between(other, axis, value + gap, math.inf)
        return valid

    # A partial layout costs its moves so far plus the cheapest remaining
    # move for each unplaced city. Keep the best bounds at each step.
    states = [(0, {}, {c: (1 << len(choices[c])) - 1 for c in ids})]
    for city in sorted(ids, key=lambda c: math.dist(starts[c], starts[leader])):
        next_states = []
        for total, placed, available in states:
            bits = available[city]
            while bits:
                bit = bits & -bits
                bits -= bit
                index = bit.bit_length() - 1
                point = choices[city][index]
                score = total + costs[city][index]
                # Even small reversals cost a tower's width.
                for other, pos in placed.items():
                    for axis in (0, 1):
                        if (location(city, axis) - location(other, axis)) * (
                            point[axis] - pos[axis]
                        ) <= 0:
                            score += GAP
                bound = score
                remaining = {}
                for other, options in available.items():
                    if other == city:
                        continue
                    kept = options & compatible(city, index, other)
                    if not kept:
                        break
                    remaining[other] = kept
                    bound += costs[other][(kept & -kept).bit_length() - 1]
                else:
                    next_states.append((bound, score, {**placed, city: point}, remaining))
        require(next_states, f"map.json: cannot separate {ids} on land")
        states = [s[1:] for s in sorted(next_states, key=lambda s: s[0])[:KEEP]]

    return refine(ids, states[0][1], starts, fits, settings)


def refine(ids, placed, starts, fits, settings):
    leader = ids[0]
    # Walk closer without changing the chosen order or narrowing the leader's gap.
    for step in (5, 1):
        changed = True
        while changed:
            changed = False
            for city in ids:
                x, y = placed.pop(city)
                best = (x, y)
                for a, b in product((0, step, -step), repeat=2):
                    point = (x + a, y + b)
                    if math.dist(point, starts[city]) >= math.dist(best, starts[city]):
                        continue
                    for other, pos in placed.items():
                        if near(point, pos, GAP):
                            break
                        delta = direction(settings[city], settings[other])
                        main = int(abs(delta[1]) > abs(delta[0]))
                        if leader in (city, other) and abs(point[main] - pos[main]) < LEADER_GAP:
                            break
                        if any(
                            (placed_axis - pos[k]) * (point[k] - pos[k]) <= 0
                            for k, placed_axis in enumerate((x, y))
                        ):
                            break
                    else:
                        if fits[city](point):
                            best = point
                placed[city] = best
                changed |= best != (x, y)
    return placed


def spread(settings, starts, fits):
    pending = list(settings)
    placed = {}
    while pending:
        ids = [pending.pop(0)]
        for city in ids:
            for other in pending.copy():
                if near(starts[city], starts[other], NEIGHBOR):
                    ids.append(other)
                    pending.remove(other)
        placed.update(cluster(ids, starts, fits, settings))
    for a, b in combinations(placed, 2):
        require(not near(placed[a], placed[b], GAP), f"map.json: {a} and {b} overlap")
    return placed


def map_parts(shapes, settings):
    """Each part has its geographic rings, projection and published coast."""
    parts = {None: ([shapes["outline"], *shapes["islands"]], projection())}
    for name, inset in shapes["insets"].items():
        if any(config.get("inset") == name for config in settings.values()):
            project = projection(
                inset["origin"], inset["parallels"], inset["scale"], inset["offset"]
            )
            parts[name] = (inset["rings"], project)
    land = {}
    for name, (rings, project) in parts.items():
        land[name] = []
        for ring in rings:
            require(len(ring) > 2, "map.json: every ring needs 3 points")
            draw = project
            # Enlarge Oahu about the inset origin so the tower has a footing.
            if name and not land[name] and "firstRingScale" in shapes["insets"][name]:
                inset = shapes["insets"][name]
                draw = projection(
                    inset["origin"], inset["parallels"], inset["firstRingScale"], inset["offset"]
                )
            land[name].append([published(draw(point)) for point in ring])
    return parts, land


def build(settings):
    parts, land = map_parts(read("map"), settings)
    starts = {}
    fits = {}
    for city, config in settings.items():
        require("location" in config, f"settings.json: {city} has no location")
        name = config.get("inset")
        require(name in parts, f"settings.json: {city} has unknown inset {name}")
        rings, project = parts[name]
        location = config["location"]
        require(
            isinstance(location, list)
            and len(location) == 2
            and all(isinstance(v, (int, float)) for v in location),
            f"settings.json: {city} has invalid location",
        )
        index = next((i for i, ring in enumerate(rings) if on_land(ring, *location)), None)
        require(
            index is not None, f"settings.json: {city} is off the map. Check location and inset"
        )
        point = project(location)
        starts[city] = tuple(round(v * 100) for v in point)
        fits[city] = footprint(land[name][index], point)
    outline, *islands = [ring for rings in land.values() for ring in rings]
    places = spread(settings, starts, fits)
    return {
        "outline": outline,
        "islands": islands,
        "tower": TOWER,
        "cities": {city: [v / 100 for v in places[city]] for city in settings},
    }


if __name__ == "__main__":
    settings = read("settings")
    parts, _ = map_parts(read("map"), settings)
    cities = build(settings)["cities"]
    for city, config in settings.items():
        _, project = parts[config.get("inset")]
        distance = math.dist(project(config["location"]), cities[city])
        print(f"{city}: {100 * distance:.1f} km at mainland scale")
