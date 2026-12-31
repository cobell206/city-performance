"""Join matched Checkbook payments to cached tax returns in nonprofits/new-york.json."""

from collections import Counter

from collect.common import OUTPUT, write_json
from collect.new_york.names import NOTES, display_names, title_case
from collect.new_york.payees import YEARS, organizations
from collect.new_york.returns import financials, thousands


def payment_details(organization):
    purposes = sorted(organization.purposes.items(), key=lambda item: -sum(item[1]))
    peak = max(max(values) for _, values in purposes)
    kept = [
        [label, [thousands(value) for value in values]]
        for label, values in purposes
        if max(values) >= 5000 or max(values) == peak
    ]
    agencies = Counter({title_case(key): value for key, value in organization.agencies.items()})
    largest = [[key, thousands(value)] for key, value in agencies.most_common(4) if value > 10000]
    return kept, largest


def city_share(organization, period, grants, revenue):
    def payments(year):
        return organization.years[year - YEARS.start] / 1000 if year in YEARS else 0

    year, month = map(int, period.split("-"))
    # Prorate the city's July–June fiscal years to the return's twelve months.
    if month > 6:
        city = (18 - month) / 12 * payments(year) + (month - 6) / 12 * payments(year + 1)
    else:
        city = (month + 6) / 12 * payments(year) + (6 - month) / 12 * payments(year - 1)
    share = max(grants / 1000, city) / revenue
    # Pass-through funds and misaligned periods can put payments far above revenue.
    if share <= 1.3:
        return min(100, round(share * 100))
    return None


def record(organization):
    name, aliases = display_names(organization)
    purposes, agencies = payment_details(organization)
    result = dict(
        n=name, e=organization.ein, p=purposes, a=agencies, c=thousands(organization.years[-1])
    )
    if aliases:
        result["w"] = aliases
    if organization.ein:
        result.update(financials(organization.ein))
    grants = result.pop("gg", 0)
    if result.get("r", 0) > 0:
        share = city_share(organization, result["d"], grants, result["r"])
        if share is not None:
            result["u"] = share
    if organization.ein in NOTES:
        result["o"] = NOTES[organization.ein]
    return result


def build():
    rows = [record(org) for org in organizations()]
    if len({row["e"] or row["n"] for row in rows}) != len(rows):
        raise ValueError("Duplicate organization")
    return rows


if __name__ == "__main__":
    write_json(OUTPUT / "nonprofits" / "new-york.json", build())
