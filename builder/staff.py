"""Build the 2017 and 2025 city payroll table from staff.json."""

from builder.inputs import omitted, require

STAFF = [
    ["police_sworn", "Police officers"],
    ["police_civilian", "Police civilians"],
    ["fire_firefighters", "Firefighters"],
    ["fire_other", "Other fire staff"],
    ["water", "Water"],
    ["sewerage", "Sewers"],
    ["solid_waste", "Trash"],
    ["electric", "Power"],
    ["streets", "Streets"],
    ["airports", "Airports"],
    ["transit", "Transit"],
    ["schools_instructional", "Teachers"],
    ["schools_other", "Other school staff"],
    ["parks", "Parks"],
    ["libraries", "Libraries"],
    ["health", "Health"],
    ["hospitals", "Hospitals"],
    ["welfare", "Social services"],
    ["housing", "Housing"],
    ["corrections", "Jails"],
    ["judicial_legal", "Courts & legal"],
    ["finance_admin", "Finance"],
    ["all", "All city workers"],
]


def pay_series(config, role, pay):
    gaps = omitted(config, "pay") - set(config.get("payExceptions", {}).get(role, []))
    if role.startswith("police_"):
        gaps |= omitted(config, "policePayroll")
    if role == "police_sworn":
        gaps |= omitted(config, "policePay")
    if role == "all":
        gaps |= omitted(config, "worker")
    years = range(2017, 2026) if len(pay) == 9 else (2017, 2025)
    return [None if year in gaps else value for year, value in zip(years, pay, strict=True)]


def table(city, config, roles):
    if config.get("estimatedStaff"):
        require(
            roles["flag2025"].startswith("G"), f"staff.json: {city} lacks the 2025 projection flag"
        )
        return []
    rows = []
    for role, label in STAFF:
        if role not in roles:
            continue
        if role.startswith("schools_") and 2025 in omitted(config, "schoolStaff"):
            continue
        if role.startswith("police_") and 2025 in omitted(config, "policePayroll"):
            continue
        first, latest = roles[role]["employees"]
        if latest and latest >= 20:
            pay = pay_series(config, role, roles[role]["pay"])
            rows.append(
                [label, first, latest, pay[0] and round(pay[0]), pay[-1] and round(pay[-1])]
            )
    return rows


def build(settings, staff, cities):
    cities["staff"] = {city: table(city, config, staff[city]) for city, config in settings.items()}
