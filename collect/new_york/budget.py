"""Aggregate adopted expense and revenue plans and metro CPI into budget.json in millions."""

from collections import defaultdict

from collect.common import DATA, OUTPUT, RAW, read_json, write_json

YEARS = list(range(2017, 2028))
AREAS = [
    ("edu", "Education & culture"),
    ("soc", "Social services & housing"),
    ("ben", "Pensions & benefits"),
    ("saf", "Safety & justice"),
    ("debt", "Debt, claims & reserves"),
    ("env", "Transport, parks & environment"),
    ("hea", "Health"),
    ("gov", "Running the government"),
]
NODES = {  # id: (name, area, agency codes)
    "doe": ("Public schools", "edu", ["040"]),
    "cuny": ("CUNY", "edu", ["042"]),
    "lib": ("Libraries & culture", "edu", ["035", "037", "038", "039", "126"]),
    "dss": ("Social Services", "soc", ["069"]),
    "dhs": ("Homeless Services", "soc", ["071"]),
    "acs": ("Children's Services", "soc", ["068"]),
    "hpd": ("Housing", "soc", ["806"]),
    "dycd": ("Youth & Community", "soc", ["260"]),
    "dfta": ("Aging & Veterans", "soc", ["125", "063"]),
    "pen": ("Pensions", "ben", ["095"]),
    "fri": ("Health insurance & benefits", "ben", []),
    "nypd": ("Police", "saf", ["056"]),
    "fdny": ("Fire", "saf", ["057"]),
    "doc": ("Correction", "saf", ["072", "073"]),
    "jus": (
        "Courts, defense & prosecutors",
        "saf",
        ["128", "781", "901", "902", "903", "904", "905", "906", "054", "017", "058"],
    ),
    "debt": ("Debt service", "debt", ["099"]),
    "clm": ("Legal claims", "debt", []),
    "res": ("Reserves & other citywide", "debt", []),
    "dsny": ("Sanitation", "env", ["827"]),
    "dep": ("Water & sewer", "env", ["826"]),
    "dot": ("Transportation", "env", ["841", "156"]),
    "mta": ("Transit subsidies", "env", []),
    "dpr": ("Parks", "env", ["846"]),
    "doh": ("Health & Mental Hygiene", "hea", ["816", "817"]),
    "hhc": ("Public hospitals", "hea", ["819"]),
    "dcas": ("Citywide Administration", "gov", ["856"]),
    "it": ("Technology", "gov", ["858", "127"]),
    "oth": ("All other offices", "gov", []),
}
KINDS = [
    ("pay", "Pay & overtime"),
    ("ben", "Benefits & pensions"),
    ("con", "Contracts"),
    ("aid", "Medicaid & cash aid"),
    ("fix", "Subsidies, claims & fixed costs"),
    ("debt", "Debt service"),
    ("sup", "Supplies, rent & other"),
    ("tbd", "Adjustments"),
]
SPENDING_TYPES = {
    "FULL TIME SALARIED": "pay",
    "UNSALARIED": "pay",
    "OTHER SALARIED": "pay",
    "ADDITIONAL GROSS PAY": "pay",
    "FRINGE BENEFITS": "ben",
    "CONTRACTUAL SERVICES": "con",
    "SOCIAL SERVICES": "aid",
    "FIXED & MISCELLANEOUS CHARGES": "fix",
    "TRANSFERS FOR DEBT SERVICE": "debt",
    "OTHER SERVICES AND CHARGES": "sup",
    "SUPPLIES AND MATERIALS": "sup",
    "PROPERTY AND EQUIPMENT": "sup",
}
AGENCIES = {code: node for node, (_, _, codes) in NODES.items() for code in codes}


def spending_node(agency, category, code):
    if agency != "098":
        return AGENCIES.get(agency, "oth")
    if category == "FRINGE BENEFITS":
        return "fri"
    if code in ("776", "767", "763", "702", "778", "760", "713"):
        return "mta"
    if code == "719":
        return "clm"
    if code in ("665", "682", "678"):
        return "jus"
    return "res"


def revenue_source(row):
    source, group = row.get("fundind_source_name"), row.get("fps_group_name") or ""
    if source == "Intra-City":
        return None
    if source == "State Grants":
        return "state"
    if source in ("Federal Grants", "Community Development"):
        return "fed"
    if source != "City Funds":
        return "fees"
    label = group.lower()
    if (label.startswith("real property") and "transfer" not in label) or "star" in label:
        return "prop"
    if "personal income" in label:
        return "pit"
    if "sale" in label:
        return "sale"
    if "corporation" in label or "unincorporated" in label:
        return "biz"
    other_taxes = (
        "transfer",
        "mortgage",
        "commercial rent",
        "hotel",
        "utility",
        "cigarette",
        "audit",
        "tax",
        "cannabis",
        "all other",
    )
    if any(term in label for term in other_taxes):
        return "otax"
    return "fees"


SOURCES = [
    ("prop", "Property tax"),
    ("pit", "Personal income tax"),
    ("biz", "Business taxes"),
    ("sale", "Sales tax"),
    ("otax", "Other taxes"),
    ("state", "State aid"),
    ("fed", "Federal aid"),
    ("fees", "Fees, fines & other"),
]


def series():
    return [0.0] * len(YEARS)


def deflators():
    prices = {}
    for path in sorted(RAW.glob("cpi_*.json")):
        for row in read_json(path)["Results"]["series"][0]["data"]:
            if row["period"] != "M13" and row["value"] not in ("-", ""):
                prices[int(row["year"]), int(row["period"][1:])] = float(row["value"])
    # BLS did not publish October 2025 during the federal shutdown.
    prices[2025, 10] = (prices[2025, 9] + prices[2025, 11]) / 2
    averages = []
    for year in YEARS:
        months = [(year - 1, month) for month in range(7, 13)]
        months.extend((year, month) for month in range(1, 7))
        values = [prices[key] for key in months if key in prices]
        averages.append(sum(values) / len(values))
    return [round(averages[-1] / value, 4) for value in averages]


def expenses(index, path, spending, objects, names):
    total = 0.0
    for row in read_json(path):
        agency = row["agency_number"].zfill(3)
        category = row.get("object_class_name")
        code = (row.get("object_code") or "").zfill(3)
        value = float(row["plan"] or 0) / 1e6
        node = spending_node(agency, category, code)
        kind = SPENDING_TYPES.get(category, "tbd")
        if code == "737" and category is None:
            kind = "con"
        spending[node, kind][index] += value
        objects[node, code][index] += value
        names[code] = row.get("object_code_name") or names.get(code, "")
        total += value
    return total


def object_details(objects):
    details = []
    for node in NODES:
        items = [(code, values) for (owner, code), values in objects.items() if owner == node]
        items.sort(key=lambda item: -max(item[1]))
        keep = set()
        for index in (0, 3, 6, 9, 10):
            largest = sorted(items, key=lambda item: -item[1][index])[:7]
            keep.update(code for code, _ in largest)
        details.extend([node, code, millions(values)] for code, values in items if code in keep)
    return details


def millions(values):
    return [round(value, 1) for value in values]


def build():
    spending = defaultdict(series)
    objects = defaultdict(series)
    receipts = defaultdict(series)
    names = {}
    adjustment = read_json(DATA / "new_york" / "budget_adjustment.json")
    for index, year in enumerate(YEARS):
        (path,) = RAW.glob(f"exp_{year - 1}????.json")
        total = expenses(index, path, spending, objects, names)
        if year == adjustment["year"]:
            amount = adjustment["millions"]
            spending["res", "tbd"][index] += amount
            objects["res", "pya"][index] += amount
            names["pya"] = "PRIOR YEAR PAYABLE ADJUSTMENT"
            total += amount
        for row in read_json(RAW / f"rev_{year - 1}.json"):
            source = revenue_source(row)
            if source:
                receipts[source][index] += float(row.get("y2") or 0) / 1e6
        gap = total - sum(values[index] for values in receipts.values())
        if abs(gap) >= 1 or abs(sum(v[index] for v in spending.values()) - total) >= 0.01:
            raise ValueError(f"Unbalanced FY{year} budget, gap {gap} million")

    details = object_details(objects)
    return {
        "years": YEARS,
        "defl": deflators(),
        "areas": AREAS,
        "kinds": KINDS,
        "src": [[key, label, millions(receipts[key])] for key, label in SOURCES],
        "nodes": [[key, label, area] for key, (label, area, _) in NODES.items()],
        "nk": [
            [node, kind, millions(values)]
            for (node, kind), values in spending.items()
            if max(map(abs, values)) >= 0.1
        ],
        "ob": details,
        "obn": {code: names[code] for _, code, _ in details},
    }


if __name__ == "__main__":
    write_json(OUTPUT / "budget.json", build())
