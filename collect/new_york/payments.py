"""Download Checkbook contract payments or rebuild fiscal totals from cached pages."""

import argparse
import html
import re
import time
from collections import Counter

from collect.common import OUTPUT, RAW, download, read_json, write_json
from collect.new_york.payees import YEARS

API = "https://www.checkbooknyc.com/api"
PAGE_SIZE = 20_000
FLOOR = 10_000


def query(year, start, size):
    return f"""<request>
    <type_of_data>Spending</type_of_data>
    <records_from>{start}</records_from>
    <max_records>{size}</max_records>
    <search_criteria>
      <criteria><name>fiscal_year</name><type>value</type><value>{year}</value></criteria>
      <criteria><name>spending_category</name><type>value</type><value>c</value></criteria>
      <criteria><name>check_amount</name><type>range</type>
        <start>{FLOOR}</start><end>9999999999</end>
      </criteria>
    </search_criteria>
    </request>""".encode()


def field(transaction, key):
    match = re.search(f"<{key}>(.*?)</{key}>", transaction, re.S)
    return html.unescape(match[1]).strip() if match else ""


def fetch_page(year, start, size):
    for attempt in range(4):
        try:
            with download(
                API,
                data=query(year, start, size),
                timeout=280,
                headers={"Content-Type": "application/xml"},
            ) as response:
                body = response.read().decode("utf-8", "replace")
            total = int(field(body, "record_count"))
            transactions = re.findall(r"<transaction>(.*?)</transaction>", body, re.S)
            if len(transactions) == min(size, total - start + 1):
                return summarize(total, transactions)
        except (OSError, ValueError):
            if attempt == 3:
                raise
        time.sleep(10 * (attempt + 1))
    raise ValueError(f"Short Checkbook response for FY{year}, starting at {start}")


def summarize(total, transactions):
    amounts = Counter()
    subcontractors = 0
    for transaction in transactions:
        # A subvendor payment can repeat money already counted under the prime contractor.
        if field(transaction, "sub_vendor") == "Yes":
            subcontractors += 1
            continue
        fields = ("payee_name", "agency", "expense_category")
        key = "\t".join(field(transaction, name) for name in fields)
        amounts[key] += float(field(transaction, "check_amount"))
    return dict(total=total, n=len(transactions), sub=subcontractors, sums=amounts)


def annual_totals(year, fetch):
    amounts = Counter()
    total = None
    start = 1
    while total is None or start <= total:
        path = RAW / "payments" / "pages" / f"{year}_{start}.json"
        if fetch and not path.exists():
            write_json(path, fetch_page(year, start, PAGE_SIZE))
        page = read_json(path)
        if total is None:
            total = page["total"]
        if page["total"] != total or page["n"] != min(PAGE_SIZE, total - start + 1):
            raise ValueError(f"Inconsistent Checkbook page {path}")
        amounts.update(page["sums"])
        start += PAGE_SIZE
    return amounts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="Download missing Checkbook pages")
    args = parser.parse_args()
    directory = RAW if args.fetch else OUTPUT
    for year in YEARS:
        totals = annual_totals(year, args.fetch)
        write_json(directory / "payments" / f"fy{year}.json", totals)


if __name__ == "__main__":
    main()
