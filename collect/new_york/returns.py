"""Read cached IRS 990 and 990-EZ XML into the nonprofit page's financial fields."""

import re
import xml.etree.ElementTree as ET
from collections import defaultdict

from collect.common import RAW
from collect.new_york.names import title_case

PUBLIC = re.compile(
    r"medicaid|medicare|gov['’]?t|gover?n?m?e?n?t|governmental|\bny[sc]\b|opwdd|per.pupil|"
    r"\b(doe|dhs|acs|dycd|hra|omh|oasas)\b",
    re.I,
)
MONTHS = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}
GONE = re.compile(
    r"[\s,(-]*\b(?:THRU|THROUGH|UNTIL|TIL|TERM\.?|END\.?|ENDED|LEFT|RETIRED|RESIGNED|TO)\b"
    rf"[\s:]*((?:{'|'.join(MONTHS)})[A-Z]*\.?\s*(?:20)?\d\d|"
    r"\d{1,2}/\d{1,2}/\d{2,4}|\d{1,2}/\d{2,4}|\d{4,6})\b\)?",
    re.I,
)

EXCLUDED = re.compile(
    r"PRIVATE|TUITION|TICKET|NON.?GOV|FIBER|SHOWTIME|PROGRAMMING|CO-?PAY|OTH\b|"
    r"INSURANCE|SOCIAL SECURITY|MAINT INC|AND FEES|PROVIDER POOL|AND CONTRACT REVENUE"
)
LEADERS = ("OfficerInd", "KeyEmployeeInd", "IndividualTrusteeOrDirectorInd")
FORMER = "FormerOfcrDirectorTrusteeInd"


def thousands(amount):
    return round(amount / 1000)


def amount(element, key):
    return float(element.findtext(key) or 0)


def filing_order(number):
    # The digit between the year and day of year is not part of the date.
    return number[:4], number[5:8], number


def latest_return(ein):
    latest = None
    best = None
    for path in (RAW / "990").glob(f"{ein}_*.xml"):
        if path.stat().st_size < 500:
            continue
        root = ET.parse(path).getroot()
        for element in root.iter():
            element.tag = element.tag.rsplit("}", 1)[-1]
        period = (root.findtext(".//TaxPeriodEndDt") or "")[:7]
        number = path.stem.split("_")[-1]
        key = (period, *filing_order(number))
        if best is None or key > best:
            best = key
            latest = period, root
    return latest


def departed(title, end):
    match = GONE.search(title)
    if not match or re.search(r"[A-Za-z]{2}", title[match.end() :]):
        return False
    date = match[1].upper().strip()
    if date[0].isalpha():
        month = MONTHS[date[:3]]
    elif "/" in date:
        month = int(date.split("/")[0])
    elif len(date) == 4 and date.startswith("20"):
        return False
    else:
        month = int(date[:-2] if len(date) == 4 else date[:-4])
    return 1 <= month <= 12 and f"20{date[-2:]}-{month:02d}" < end


def person(element, period, leader):
    name = element.findtext("PersonNm") or ""
    title = element.findtext("TitleTxt") or ""
    former = element.find(FORMER) is not None or "FORMER" in (name + title).upper()
    name = re.sub(r"\s*\bFORMER\b\s*", " ", name, flags=re.I).strip()
    former = (former and "CURRENT" not in title.upper()) or departed(title, period)
    former = former or departed(name, period)
    name = GONE.sub("", name).strip(" -,(")
    title = re.sub(r"\s*\bFORMER\b\s*$", "", title, flags=re.I)
    return title_case(name) if leader else "", title_case(title), int(former)


def compensation(element, short_form):
    if short_form:
        extras = amount(element, "EmployeeBenefitProgramAmt")
        extras += amount(element, "ExpenseAccountOtherAllwncAmt")
        return amount(element, "CompensationAmt"), 0, extras
    return (
        amount(element, "ReportableCompFromOrgAmt"),
        amount(element, "ReportableCompFromRltdOrgAmt"),
        amount(element, "OtherCompensationAmt"),
    )


def payroll(form, period, short_form):
    staff = []
    own = listed = 0
    group = "OfficerDirectorTrusteeEmplGrp" if short_form else "Form990PartVIISectionAGrp"
    for element in form.findall(group):
        direct, related, other = compensation(element, short_form)
        current = any(element.find(key) is not None for key in LEADERS)
        leader = short_form or current or element.find(FORMER) is not None
        if not short_form and current:
            own += direct
        if not short_form and leader:
            listed += direct + other
        total = direct + related + other
        if total < 1000:
            continue
        name, title, former = person(element, period, leader)
        source = 0
        if related > direct:
            source = 2 if direct else 1
        staff.append(
            [
                name,
                title,
                thousands(total),
                former,
                source,
                thousands(direct + related),
                int(bool(related)),
            ]
        )
    staff.sort(key=lambda row: -row[2])
    return staff, own, listed


def match_schedule_j(root, staff):
    # Both schedules report taxable pay, but only Schedule J separates base and bonus.
    pay = defaultdict(list)
    for row in root.findall(".//IRS990ScheduleJ/RltdOrgOfficerTrstKeyEmplGrp"):
        base = amount(row, "BaseCompensationFilingOrgAmt")
        bonus = amount(row, "BonusFilingOrganizationAmount")
        other = amount(row, "OtherCompensationFilingOrgAmt")
        related = amount(row, "CompensationBasedOnRltdOrgsAmt")
        related_bonus = amount(row, "BonusRelatedOrganizationsAmt")
        related_other = amount(row, "OtherCompensationRltdOrgsAmt")
        total = thousands(base + bonus + other + related + related_bonus + related_other)
        pay[total].append(thousands(base + bonus + related + related_bonus))
    for person_row in staff:
        taxable = person_row[5]
        matches = pay.get(taxable) or pay.get(taxable - 1) or pay.get(taxable + 1)
        if matches and len(matches) == 1:
            person_row[5] = matches[0]


def contractors(form):
    entries = []
    for row in form.findall("ContractorCompensationGrp"):
        name = row.findtext("ContractorName/BusinessName/BusinessNameLine1Txt")
        if not name:
            name = row.findtext("ContractorName/PersonNm")
        if name:
            services = title_case(row.findtext("ServicesDesc")).capitalize()
            entries.append([title_case(name), services, thousands(amount(row, "CompensationAmt"))])
    return sorted(entries, key=lambda row: -row[2])[:5]


def expenses(form, own, listed):
    def total(group):
        return amount(form, group + "/TotalAmt")

    spending = total("TotalFunctionalExpensesGrp")
    payroll_groups = (
        "CompCurrentOfcrDirectorsGrp",
        "CompDisqualPersonsGrp",
        "OtherSalariesAndWagesGrp",
        "PensionPlanContributionsGrp",
        "OtherEmployeeBenefitsGrp",
        "PayrollTaxesGrp",
    )
    staff = sum(total(group) for group in payroll_groups)
    filed = total("CompCurrentOfcrDirectorsGrp") + total("CompDisqualPersonsGrp")
    executives = min(staff, max(filed, own))
    fees = sum(amount(row, "TotalAmt") for row in form if row.tag.startswith("FeesForS"))
    occupancy = total("OccupancyGrp")
    rest = spending - staff - occupancy - fees
    # Some filers report ordinary payroll on the officer lines.
    if filed > 1.5 * listed and filed - listed > 0.05 * spending:
        if total("OtherSalariesAndWagesGrp") < filed:
            executives = None
    if spending <= 0 or rest < -0.01 * spending or min(executives or 0, staff, occupancy, fees) < 0:
        return None
    return [
        None if executives is None else thousands(executives),
        thousands(staff - (executives or 0)),
        thousands(occupancy),
        thousands(fees),
        max(0, thousands(rest)),
    ]


def public_revenue(form):
    fees = 0
    for row in form.findall("ProgramServiceRevenueGrp"):
        label = row.findtext("Desc") or ""
        if PUBLIC.search(label) and not EXCLUDED.search(label.upper()):
            fees += amount(row, "TotalRevenueColumnAmt")
    return amount(form, "GovernmentGrantsAmt") + fees


def financials(ein):
    latest = latest_return(ein)
    if latest is None:
        return {}
    period, root = latest
    form = root.find(".//IRS990")
    short_form = form is None
    if short_form:
        form = root.find(".//IRS990EZ")
    if form is None:
        return {}
    staff, own, listed = payroll(form, period, short_form)
    match_schedule_j(root, staff)
    top = next((row for row in staff if not row[3]), None)
    revenue = "TotalRevenueAmt" if short_form else "CYTotalRevenueAmt"
    spending = "TotalExpensesAmt" if short_form else "CYTotalExpensesAmt"
    result = dict(
        d=period,
        r=thousands(amount(form, revenue)),
        x=thousands(amount(form, spending)),
        s=int(amount(form, "TotalEmployeeCnt")),
        h=int(amount(form, "IndivRcvdGreaterThan100KCnt")),
        na=thousands(amount(form, "NetAssetsOrFundBalancesEOYAmt")),
        t=top[2] if top else 0,
        pl=[row[:5] for row in staff[:5]],
        k=contractors(form),
        gg=public_revenue(form),
    )
    if not short_form and amount(form, spending) > 0:
        mix = expenses(form, own, listed)
        if mix:
            result["m"] = mix
    if top:
        result["q"] = top[5]
        if top[6]:
            result["qa"] = 1
    return result
