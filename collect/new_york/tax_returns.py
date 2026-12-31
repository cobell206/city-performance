"""Select recent IRS filings from annual indexes and cache XML from GivingTuesday or the IRS."""

import argparse
import csv
import io
from collections import defaultdict
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import BadZipFile, ZipFile

from collect.common import RAW, download
from collect.new_york.archives import RemoteArchive, extract
from collect.new_york.payees import organizations
from collect.new_york.returns import filing_order

IRS = "https://apps.irs.gov/pub/epostcard/990/xml"
LAKE = "https://gt990datalake-rawdata.s3.amazonaws.com/EfileData/XmlFiles"
YEARS = range(2024, 2027)


def filter_index(year, eins):
    path = RAW / f"np_index_{year}.csv"
    if path.exists():
        return
    with download(f"{IRS}/{year}/index_{year}.csv", timeout=400) as response:
        rows = csv.reader(io.TextIOWrapper(response, encoding="utf-8-sig", newline=""))
        with NamedTemporaryFile(
            mode="w", encoding="utf-8", newline="", dir=RAW, delete=False
        ) as target:
            writer = csv.writer(target)
            for row in rows:
                if len(row) > 2 and row[2] in eins:
                    writer.writerow(row)
        Path(target.name).replace(path)


def filings(eins):
    records = defaultdict(set)
    for year in YEARS:
        with (RAW / f"np_index_{year}.csv").open(encoding="utf-8-sig", newline="") as source:
            for row in csv.reader(source):
                if row[2] in eins and row[6] in ("990", "990EZ"):
                    records[row[2]].add((row[3], row[4], row[8], row[9] if len(row) > 9 else ""))
    return records


def newest(records):
    return max(records, key=lambda row: (row[0], *filing_order(row[2])))


def candidates(records):
    # Keep the latest period and filing first, then try older filings if the copy is missing.
    ordered = sorted(records, reverse=True)[:3]
    return list(dict.fromkeys([newest(records), *ordered]))


def cache(ein, number, content):
    if len(content) <= 500 or not content.lstrip().startswith((b"<", b"\xef\xbb\xbf")):
        return False
    path = RAW / "990" / f"{ein}_{number}.xml"
    with NamedTemporaryFile(dir=path.parent, delete=False) as target:
        target.write(content)
    Path(target.name).replace(path)
    return True


def available(ein, number):
    path = RAW / "990" / f"{ein}_{number}.xml"
    return path.exists() and path.stat().st_size > 500


def from_lake(ein, records):
    for _, _, number, _ in candidates(records):
        if available(ein, number):
            return
        try:
            with download(f"{LAKE}/{number}_public.xml", timeout=60) as response:
                if cache(ein, number, response.read()):
                    return
        except OSError:
            continue


def from_irs(missing):
    # Some filings appear in another part of the same monthly archive.
    archives = defaultdict(list)
    for ein, (_, _, number, archive) in missing.items():
        if archive:
            for part in dict.fromkeys([archive, *(archive[:-1] + letter for letter in "BAC")]):
                archives[part].append((ein, number))
    for part, entries in archives.items():
        needed = [(ein, number) for ein, number in entries if not available(ein, number)]
        if not needed:
            continue
        url = f"{IRS}/{part[:4]}/{part}.zip"
        try:
            with RemoteArchive(url) as source, ZipFile(source) as archive:
                paths = {Path(name).name: name for name in archive.namelist()}
                for ein, number in needed:
                    name = paths.get(f"{number}_public.xml")
                    if name:
                        cache(ein, number, extract(archive, name))
        except (OSError, BadZipFile) as error:
            print(f"{part}: {error}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="Download missing indexes and XML")
    args = parser.parse_args()
    eins = {org.ein for org in organizations() if org.ein}
    if args.fetch:
        (RAW / "990").mkdir(parents=True, exist_ok=True)
        for year in YEARS:
            filter_index(year, eins)
    records = filings(eins)
    if args.fetch:
        for ein, entries in records.items():
            from_lake(ein, entries)
        from_irs({ein: newest(entries) for ein, entries in records.items()})
    missing = [ein for ein, entries in records.items() if not available(ein, newest(entries)[2])]
    print(f"{len(records)} indexed organizations, {len(missing)} missing their newest XML")


if __name__ == "__main__":
    main()
