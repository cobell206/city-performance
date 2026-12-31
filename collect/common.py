"""Locate collection inputs and outputs, read and write JSON, and request agency data."""

import json
import os
import time
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
RAW = Path(os.environ.get("RAW_DIR", DATA / "raw"))
OUTPUT = Path(os.environ.get("OUTPUT_DIR", ROOT / "site" / "data"))


def read_json(path):
    with path.open(encoding="utf-8") as source:
        return json.load(source)


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as target:
        temporary = Path(target.name)
        try:
            json.dump(value, target, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
            target.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def download(url, *, data=None, headers=None, method=None, timeout=90):
    request = Request(url, data=data, headers=headers or {}, method=method)
    request.add_header("User-Agent", "CityComparisonData/1.0")
    time.sleep(0.5)
    return urlopen(request, timeout=timeout)
