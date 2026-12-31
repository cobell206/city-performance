"""Match Checkbook payments and New York IRS records using checked payee decisions."""

import csv
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from difflib import SequenceMatcher

from collect.common import DATA, RAW, read_json

YEARS = range(2017, 2027)
STOP = set("THE INC INCORPORATED CORP CORPORATION LLC LTD CO COMPANY OF AND NFP".split())
# Known nonprofits whose city name differs from the IRS name. None = no return identified.
KNOWN = {
    "HELP SOCIAL SERVICE CORPORATION": "911922828",
    "HELP BRONX": "911922828",
    "H.E.L.P. DAY CARE CORP": "911922828",
    "YMCA OF GREATER NEW YORK": "131624228",
    "C C M S": None,
    "LEXINGTONSCHOOL FOR THE DEAF": None,
    "BARRIER FREE LIVING INC": None,
    "PALLADIA, INC.": None,
    "THE CHEDER": None,
    "NEW YORK ABORTION ACCESS FUND": None,
    "VOLUNTEERS OF AMERICA GREATER NEW YORK INC": "581959781",
    "NEW YORK CITY ECONOMIC DEVELOPMENT CORPORATION": None,
    "NYSARC INC NEW YORK CITY CHAPTER": "135596746",
    "VOCATIONAL INSTRUCTION PROJECT COMMUNITY SERVICES INC": "133224700",
    "SUS-URGENT HOUSING PROGRAMS INC": "320353562",
    "SAMUEL FIELD YM & YWHA INC": "113071518",
    "WEST SIDE FEDERATION FOR SENIOR AND SUPPORTIVE HOUSING INC": "132926433",
    "STANLEY M ISAACS NEIGHBORHOOD CENTER INC": None,
    "BROOKLYN MUSEUM OF ART": "111672743",
    "UNION SETTLEMENT ASSOCIATION INC": "131632530",
    "THE PUERTO RICAN ORGANIZATION TO MOTIVATE, ENLIGHTEN AND SER": "132663328",
    "CENTER FOR URBAN COMMUNITY SERVICES INC": "133687891",
}
AMBIGUOUS = {
    "VOICE CHARTER SCHOOL",
    "RAINBOW CHILD DEVELOPMENT CENTER INC.",
    "LIFE CAMP INC",
    "ST JOHNS LUTHERAN SCHOOL",
}  # fuzzy match would be a different school
SERVICES = (
    "HOMELESS",
    "MENTAL",
    "PAYMENTS TO DELEGATE",
    "EDUCATION & REC",
    "CHILDRENS CHAR",
    "DAY CARE",
    "CHILD WELFARE",
    "AIDS SERV",
    "EMPLOYMENT SERV",
    "PMTS CONTRACT",
    "PROF SERV LEGAL",
    "HOME CARE",
    "HEAD START",
    "PAY TO CULT",
    "PAYMENTS TO CULT",
    "SOCIAL SERVICES",
)
PURPOSE = [
    ("CHARTER", "Charter schools"),
    ("HOMELESS", "Homeless services"),
    ("LIBRAR", "Libraries & culture"),
    ("CULTUR", "Libraries & culture"),
    ("DAY CARE", "Early childhood & special ed"),
    ("HEAD START", "Early childhood & special ed"),
    ("PMTS CONTRACT", "Early childhood & special ed"),
    ("MENTAL", "Health & mental health"),
    ("AIDS", "Health & mental health"),
    ("CHILDRENS CHAR", "Foster care & child welfare"),
    ("CHILD WELF", "Foster care & child welfare"),
    ("FOSTER", "Foster care & child welfare"),
    ("EDUCATION & REC", "Youth & community"),
    ("LEGAL", "Legal & eviction help"),
    ("MAINT & OPER", "School upkeep & buses"),
    ("TRANSP OF PUPILS", "School upkeep & buses"),
    ("DELEGATE", "Aging, justice & jobs"),
    ("EMPLOYMENT", "Aging, justice & jobs"),
]


def purpose(category, agency):
    # The same expense code can describe different services across agencies.
    if category == "HOMELESS FAMILY SERVICES" and agency == "Department of Social Services":
        return "Legal & eviction help"
    if "DELEGATE" in category.upper() and agency.startswith("Department of Youth"):
        return "Youth & community"
    return next((label for key, label in PURPOSE if key in category.upper()), "Other")


def normalized(name):
    name = re.sub(r"['’.]", "", name.upper()).replace("&", " AND ")
    words = re.sub(r"[^A-Z0-9]+", " ", name).split()
    return " ".join(word for word in words if word not in STOP).replace("NEW YORK CITY", "NYC")


def annual():
    return [0.0] * len(YEARS)


@dataclass
class Payments:
    name: str
    years: list = field(default_factory=annual)
    purposes: dict = field(default_factory=lambda: defaultdict(annual))
    agencies: Counter = field(default_factory=Counter)
    categories: Counter = field(default_factory=Counter)
    total: float = 0.0


@dataclass
class Organization:
    ein: str | None
    name: str = ""
    names: list = field(default_factory=list)
    years: list = field(default_factory=annual)
    purposes: dict = field(default_factory=lambda: defaultdict(annual))
    agencies: Counter = field(default_factory=Counter)
    latest: tuple = (-1, 0)

    def add(self, payments):
        self.names.append(payments.name)
        self.agencies += payments.agencies
        for index, value in enumerate(payments.years):
            self.years[index] += value
            if value and (index, value) > self.latest:
                self.latest = (index, value)
                self.name = payments.name
        for label, values in payments.purposes.items():
            for index, value in enumerate(values):
                self.purposes[label][index] += value


def payments_by_name():
    payees = {}
    for index, year in enumerate(YEARS):
        for key, amount in read_json(RAW / "payments" / f"fy{year}.json").items():
            name, agency, category = key.split("\t")
            name = " ".join(name.split())
            payee = payees.setdefault(name, Payments(name))
            payee.total += amount
            payee.years[index] += amount
            payee.categories[category] += amount
            payee.purposes[purpose(category, agency)][index] += amount
            if year == YEARS[-1]:
                payee.agencies[agency] += amount
    return payees.values()


class Registry:
    def __init__(self):
        self.decisions = read_json(DATA / "new_york" / "np_decisions.json")
        self.records = defaultdict(list)
        with (RAW / "irs_eo_ny.csv").open(encoding="utf-8-sig", newline="") as source:
            for row in csv.DictReader(source):
                self.records[normalized(row["NAME"])].append(row)
        self.tokens = defaultdict(set)
        for key in self.records:
            for word in key.split():
                self.tokens[word].add(key)

    def similar(self, key):
        # Break ties alphabetically so candidate selection is independent of Python's hash seed.
        words = sorted(set(key.split()), key=lambda w: (len(self.tokens[w]) or 1e9, w))
        candidates = set()
        for word in words[:3]:
            if len(self.tokens[word]) < 1500:
                candidates.update(self.tokens[word])
        # The length bound rules out most names before the full sequence comparison.
        scores = []
        for other in candidates:
            matcher = SequenceMatcher(None, key, other)
            if matcher.real_quick_ratio() >= 0.92 and matcher.quick_ratio() >= 0.92:
                scores.append((matcher.ratio(), other))
        score, best = max(scores, default=(0, ""))
        if score >= 0.92 and self.records[best][0]["SUBSECTION"] == "03":
            return self.records[best][0]["EIN"]
        return None

    def match(self, payee):
        name = payee.name
        if name in self.decisions:
            decision = self.decisions[name]
            if not decision["nonprofit"]:
                return None
            return decision["ein"] or decision.get("group", name), decision["ein"]
        if name in KNOWN:
            return KNOWN[name] or name, KNOWN[name]

        key = normalized(name)
        matches = self.records.get(key, [])
        if not matches and len(name) >= 55:
            matches = [
                row
                for other in sorted(self.records)
                if other.startswith(key)
                for row in self.records[other]
                if row["SUBSECTION"] == "03"
            ]
        charities = [row for row in matches if row["SUBSECTION"] == "03"]
        if charities:
            best = max(charities, key=lambda row: float(row["REVENUE_AMT"] or 0))
            return best["EIN"], best["EIN"]
        if matches:
            return None

        category = payee.categories.most_common(1)[0][0]
        charter = category == "CHARTER SCHOOLS"
        if name not in AMBIGUOUS and (charter or category.startswith(SERVICES)):
            ein = self.similar(key)
            if ein:
                return ein, ein
        return (name, None) if charter else None


def organizations():
    registry = Registry()
    groups = {}
    for payee in payments_by_name():
        match = registry.match(payee)
        if match and payee.total > 0:
            key, ein = match
            groups.setdefault(key, Organization(ein)).add(payee)
    eligible = [org for org in groups.values() if max(org.years) >= 100_000]
    return sorted(eligible, key=lambda org: -org.years[-1])
