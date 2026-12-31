"""Format payee and IRS names for the nonprofit page."""

import re

SMALL = set("of and the for in on to at by a an de del la y with".split())
ACRONYMS = set(
    (
        "NYC NY II III IV VI USA LLC LLP PLLC NYU CUNY YMCA YWCA YM YWHA YMHA HIV AIDS "
        "CEO CFO COO CTO CIO CPO CAO EVP SVP VP AVP HR IT MD RN NP CCMS CAMBA SCO HANYC "
        "KIPP LEAP VNS AHRC NYSARC PS IS JCC BRC DB IS CASES RAICES HELP DBA PC AECI "
        "SUS SBH HRA CHDFS UFT CDW TASC BTQ SMC DBI ED DC GC CMO CHRO NYS SEIU HS HVAC "
        "DOE DHS DSS FKA TV"
    ).split()
)

BY_EIN = {
    "812621466": "NYC School Support Services",
    "131887440": "New York Public Library",
    "364629540": "Success Academy Charter Schools",
    "911922828": "HELP USA",
    "135562265": "The Legal Aid Society",
    "132668080": "CASES (Alternative Sentencing & Employment)",
    "132995128": "Neighborhood Association for Inter-Cultural Affairs (NAICA)",
    "133224700": "VIP Community Services",
    "113071518": "Commonpoint",
    "135596746": "AHRC New York City",
    "132663328": "Promesa",
    "113871134": "Common Ground Management",
    "132736659": "Bowery Residents' Committee",
    "133076376": "Covenant House New York (Under 21)",
    "133254484": "BronxWorks",
    "132792409": "Community Preservation Corporation",
    "204994398": "Housing Partners of New York (Housing Bridge)",
    "853531873": "NYC School Bus Umbrella Services",
    "205118947": "Achievement First Brooklyn Charter Schools",
    "203505981": "Uncommon New York City Charter Schools",
    "834247585": "KIPP NYC Public Charter Schools",
}
BY_NAME = {
    "NEW YORK CITY ECONOMIC DEVELOPMENT CORPORATION": "NYC Economic Development Corporation",
    "C C M S": "CCMS",
    "LEXINGTONSCHOOL FOR THE DEAF": "Lexington School for the Deaf",
    "BHRAGS HOME CARE CORP": "BHRAGS Home Care",
    "SUS-URGENT HOUSING PROGRAMS INC": "SUS Urgent Housing Programs",
    "CHILDREN'S AID SOCIETY COMMUNTIY CHARTER SCHOOL": (
        "Children's Aid Society Community Charter School"
    ),
    "Project Redirect Inc Of The District Of Columbia": (
        "Project Redirect of the District of Columbia"
    ),
}
NOTES = {
    "853531873": "Set up by the city in fiscal 2022 to take over a private school bus company.",
    "833283722": "Books hotels for the city’s asylum-seeker shelters, so most of this passes "
    "through. The hotel association, not a charity, held the earlier contract.",
    "364629540": "Executives are paid by a separate management nonprofit, Success Academy "
    "Charter Schools Inc. It reported $1.21M for chief executive Eva Moskowitz, "
    "year ended June 2025.",
    "203505981": "Executives are paid by a separate management nonprofit, Uncommon Schools. It "
    "reported $807K for co-chief executive Julie Jackson, year ended June 2025.",
    "112480339": "The former chief executive’s $2.18M includes a $1.46M payout. Most of the "
    "$2.18M was reported in earlier years.",
    "911922828": "Combines three HELP payees. The return covers HELP USA and its affiliates.",
}


def capitalize(match):
    word = match[0]
    if word.upper() == "PHD":
        return "PhD"
    if word.upper() in ACRONYMS:
        return word.upper()
    if re.match(r"[A-Z]'", word):
        return word[:2] + word[2:].capitalize()
    return word.capitalize()


def title_case(text):
    text = re.sub(r"\s+", " ", (text or "").strip())
    if not text or (text != text.upper() and text != text.lower()):
        return text
    words = []
    for index, word in enumerate(text.split()):
        core = re.sub(r"[^A-Za-z]", "", word).upper()
        if core in ACRONYMS:
            words.append(word.upper())
        elif index and word.lower() in SMALL:
            words.append(word.lower())
        else:
            words.append(re.sub(r"[A-Za-z]+('[A-Za-z]{2,})?", capitalize, word))
    text = re.sub(r"\bMc([a-z])", lambda match: "Mc" + match[1].upper(), " ".join(words))
    return re.sub(r"'S\b", "'s", text)


def short_name(name):
    return re.sub(
        r",?\s+(Inc|Corp|Corporation|Incorporated)\.?,?$", "", title_case(name), flags=re.I
    )


def comparison_key(name):
    return re.sub(r"\W|THE", "", name.upper())


def display_names(organization):
    name = BY_EIN.get(organization.ein) or BY_NAME.get(organization.name)
    name = name or short_name(organization.name)
    aliases = dict.fromkeys(short_name(entry) for entry in organization.names)
    previous = [alias for alias in aliases if comparison_key(alias) != comparison_key(name)]
    return name, previous[:4]
