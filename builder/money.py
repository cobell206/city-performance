"""Aggregate Census finance columns into per-resident spending, revenue and debt."""

from builder.inputs import by_city, check_length, omitted, require

GROUPS = [
    ["edu", "Education", "edu"],
    ["health", "Health", "hea"],
    ["social", "Social services", "soc"],
    ["safety", "Police, fire & jails", "saf"],
    ["move", "Roads & transport", "ben"],
    ["place", "Housing, parks & sewers", "env"],
    ["debt", "Interest", "debt"],
    ["gov", "Administration & other", "gov"],
]
ITEMS = [
    ["schools", "Schools", "edu", ["educ_elem_sec"]],
    ["college", "Colleges & libraries", "edu", ["educ_higher", "libraries"]],
    ["hospitals", "Hospitals", "health", ["hospitals"]],
    ["health", "Public health", "health", ["health"]],
    ["welfare", "Social services", "social", ["public_welfare"]],
    ["police", "Police", "safety", ["police"]],
    ["fire", "Fire", "safety", ["fire"]],
    ["jails", "Jails & inspections", "safety", ["corrections", "inspection"]],
    ["roads", "Roads, airports & ports", "move", ["transportation"]],
    ["housing", "Housing", "place", ["housing_commdevt"]],
    ["parks", "Parks & nature", "place", ["parks_recreation", "natural_resources"]],
    ["sewers", "Sewers & trash", "place", ["sewers", "waste_mgmt"]],
    ["interest", "Interest", "debt", ["interest_general"]],
    ["admin", "Administration & other", "gov", ["administration", "misc"]],
]
REV = [
    ["property", "Property tax", ["tax_property"]],
    ["sales", "Sales taxes", ["tax_sales_general", "tax_sales_selectiv"]],
    ["income", "Income tax", ["tax_income"]],
    ["othertax", "Other taxes", ["tax_licenses", "tax_transfer", "tax_misc"]],
    ["state", "State aid", ["igr_state"]],
    ["federal", "Federal aid", ["igr_federal"]],
    ["charges", "Fees & charges", ["charges"]],
    ["misc", "Interest, fines & other", ["misc_general_rev"]],
]
GOVS = [
    ["city", "City"],
    ["cnty", "County"],
    ["schl", "School districts"],
    ["spec", "Special districts"],
]

YEARS = range(2006, 2025)


def totals(columns, items, index):
    return {item[0]: sum(columns[key][index] or 0 for key in item[-1]) for item in items}


def government_split(columns, index):
    return [
        [
            round(
                sum(
                    columns[f"{key}_{government}"][index] or 0
                    for _, _, category, keys in ITEMS
                    if category == group
                    for key in keys
                )
            )
            for group, _, _ in GROUPS
        ]
        for government, _ in GOVS
    ]


def last_year_flow(columns):
    flow = []
    for government_index, (government, _) in enumerate(GOVS):
        for item_index, (_, _, _, keys) in enumerate(ITEMS):
            amount = round(sum(columns[f"{key}_{government}"][-1] or 0 for key in keys))
            if amount >= 1:
                flow.append([government_index, item_index, amount])
    return flow


def finance_record(city, columns, config):
    for key, values in columns.items():
        check_length(values, len(YEARS), f"money.json: {city} {key}")
    spending = {key: [] for key, *_ in ITEMS}
    revenue = {key: [] for key, *_ in REV}
    split = []
    for index, year in enumerate(YEARS):
        expenses = totals(columns, ITEMS, index)
        receipts = totals(columns, REV, index)
        governments = government_split(columns, index)
        total = columns["spending_general"][index]
        label = f"money.json: {city} {year}"
        require(abs(sum(expenses.values()) - total) < 1, f"{label}: spending does not add up")
        require(
            abs(sum(receipts.values()) - columns["rev_general"][index]) < 1,
            f"{label}: revenue does not add up",
        )
        require(
            abs(sum(map(sum, governments)) - total) < 20, f"{label}: government totals disagree"
        )
        for key, value in expenses.items():
            spending[key].append(round(value, 1))
        for key, value in receipts.items():
            revenue[key].append(round(value, 1))
        split.append(governments)
    for key, values in spending.items():
        # A missing service in the budget need not mean missing pay for its workers.
        for year in omitted(config, key) | omitted(config, f"budget:{key}"):
            values[year - YEARS.start] = None
    debt_gaps = omitted(config, "debt")
    return {
        "y0": YEARS.start,
        "pop": [round(value) for value in columns["city_population"]],
        "v": spending,
        "rev": revenue,
        "debt": [
            None if year in debt_gaps else value and round(value)
            for year, value in zip(YEARS, columns["debt_outstanding"], strict=True)
        ],
        "flow": last_year_flow(columns),
        "by": split,
    }


def add_flags(settings, cities):
    for setting, output in [
        ("uncertain", "doubt"),
        ("definitionChanges", "breaks"),
        ("unranked", "noRank"),
    ]:
        flags = {city: config[setting] for city, config in settings.items() if setting in config}
        ordered = sorted(flags, key=lambda city: flags[city].get("order", 999))
        cities[output] = {
            city: {
                key: value for key, value in flags[city].items() if key not in ("reason", "order")
            }
            for city in ordered
        }


def build(settings, cities):
    finance = by_city("money", settings)
    cities["groups"] = GROUPS
    cities["items"] = [item[:3] for item in ITEMS]
    cities["govs"] = [label for _, label in GOVS]
    cities["revs"] = [item[:2] for item in REV]
    cities["money"] = {
        city: finance_record(city, finance[city], config) for city, config in settings.items()
    }
    add_flags(settings, cities)
    return finance
