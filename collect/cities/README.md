# City data

Run from the repository root with Python 3.12 or later. The page build reads the
inputs in `data/`. To regenerate one, run `python3 -m collect.cities.NAME` with the script
name below, omitting `.py`. The collectors read `RAW_DIR/cities/` (default `data/raw/cities/`)
and write to `OUTPUT_DIR` (default `data/`). Set `OUTPUT_DIR` to a separate directory to preserve the existing inputs.
Only `fbi.py --fetch` requests missing downloads. All other runs use local files.

[fields and units](../../data/README.md) and [source registry](../../data/sources.json)
describe the inputs and local citations.

| File in `data/`                                              | Script              | Agency download pages                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `money.json`                                                 | `census_finance.py` | Census [finance surveys](https://www.census.gov/programs-surveys/gov-finances.html), [historical files](https://www.census.gov/programs-surveys/gov-finances/data/historical-data.html), [population estimates](https://www.census.gov/programs-surveys/popest.html), [TIGERweb](https://tigerweb.geo.census.gov/), [school finance](https://www.census.gov/programs-surveys/school-finances.html), [SAIPE](https://www.census.gov/programs-surveys/saipe.html), [BLS CPI](https://www.bls.gov/cpi/) |
| `fbi.json`                                                   | `fbi.py`            | FBI [Crime Data Explorer](https://cde.ucr.cjis.gov/)                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `homelessness.json`                                          | `homelessness.py`   | HUD [local reports](https://files.hudexchange.info/reports/published/), [performance workbook](https://files.hudexchange.info/resources/documents/System-Performance-Measures-Data.xlsx), Census [population estimates](https://www.census.gov/programs-surveys/popest.html)                                                                                                                                                                                                                         |
| `staff.json`                                                 | `staff.py`          | Census [public employment and payroll](https://www.census.gov/programs-surveys/apes.html)                                                                                                                                                                                                                                                                                                                                                                                                            |
| `schools.json`                                               | `schools.py`        | Census [SAIPE](https://www.census.gov/programs-surveys/saipe.html), [BEA price parities](https://www.bea.gov/data/prices-inflation/regional-price-parities-state-and-metro-area), [NCES district directory](https://nces.ed.gov/ccd/), [Urban Institute CCD extracts](https://educationdata.urban.org/)                                                                                                                                                                                              |
| `naep.json`                                                  | `naep.py`           | NCES [NAEP Data Service](https://www.nationsreportcard.gov/Dataservice/GetAdhocData.aspx)                                                                                                                                                                                                                                                                                                                                                                                                            |
| `cpi.json`                                                   | `cpi.py`            | BLS [CUUR0000SA0](https://data.bls.gov/timeseries/CUUR0000SA0)                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `costs.json`                                                 | assembled by hand   | Census [school finance](https://www.census.gov/programs-surveys/school-finances.html), FTA [transit data](https://data.transportation.gov/resource/npsm-38gk.json), FBI [employee data](https://cde.ucr.cjis.gov/)                                                                                                                                                                                                                                                                                   |
| `nonprofits.json`                                            | assembled by hand   | [IRS returns and master file](https://www.irs.gov/charities-non-profits/tax-exempt-organization-search-bulk-data-downloads), [public XML](https://registry.opendata.aws/irs990/), city payments                                                                                                                                                                                                                                                                                                      |
| `crime.json`                                                 | assembled by hand   | [FBI](https://cde.ucr.cjis.gov/), state and local police reports                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `jail.json`, `jail-sources.json`                             | assembled by hand   | [BJS jail tables](https://bjs.ojp.gov/library/publications/jail-inmates-midyear-2010-statistical-tables), [BJA awards](https://bja.ojp.gov/program/scaap/funding), [Census estimates](https://www.census.gov/programs-surveys/popest.html), local authorities                                                                                                                                                                                                                                        |
| `mayors.json`, `settings.json`, `notes.json`, `sources.json` | assembled by hand   | City offices, news reports and the sources above                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## Inputs and methods

Paths below are relative to `RAW_DIR/cities/`. The small files in `data/collect/` record
the choices needed to interpret the downloads. The collectors also use city IDs and
selected settings from `data/settings.json`.

- **Finance.** Use `cog/hist.zip` for 2006–11, `cog/PID_to_GID.zip` and the annual
  `cog/YYYY.zip` files for 2012–24. Use the revised 2017 and 2018 archives named
  `YYYY_revised.zip`. The two 2012 editions disagree on some items. The individual
  unit file takes precedence. Population inputs are `cog/pop/sub-est00int.csv`,
  `cog/pop/sub-est2020int.csv` and `census_b2/sub-est2025.csv`. Use `f33/elsec23.txt`
  and `elsec24.txt` for district IDs, `saipe/sd21-*.txt` for district populations and
  `cog/cpi_us_2005_2013.json` alongside the CPI files below.
- **Boundaries.** Under `cog/areas/`, use TIGERweb place polygons `PLACE.json`,
  populated block points `blocks_PLACE.json` as arrays of population, longitude and
  latitude, and `districts_PLACE_LAYER.json` for school layers 12, 14 and 16.
  `population_PLACE.json` supplies 2020 district totals where specified. San Diego
  also uses `palomar_health.json` from [county GIS](https://gis-public.sandiegocounty.gov/arcgis/rest/services/Palomar_Health_District_Map_MIL1/MapServer/1)
  and `blocks_palomar.json`. The collector tests each block point against the polygons.
  It includes independent school districts covering over 1% of city residents. County
  shares vary annually. School shares stay fixed. The settings specify special districts,
  service areas, exclusions, overlapping returns and years of operation.
- **Spending.** Count direct general spending and omit local aid from revenue.
  Exclude private borrowers' bonds and estimate their share of interest on both sides.
  Interpolate missing returns in 2024 dollars and use the nearest year at either end.
  Skip years listed under `missing` in `money_settings.json`.
  The Census series shows a sharp increase in administration in 2022 in New York,
  Chicago, Philadelphia and Jacksonville. New York's street spending largely disappears.
  Harris County's 2023 return covers seven months. These breaks affect totals.
- **Crime.** Use `fbi/ORI_OFFENSE.json` from the summarized agency endpoint for
  January 2006 through December 2025. A zero count and an absent month differ.
  The rape series starts in 2017 after definition changes. New York uses its own police
  data for rape. Annual checks, substitutions, local totals and partial-year comparisons
  are entered separately in `crime.json`.
- **Homelessness.** Use HUD Population and Subpopulation, Housing Inventory,
  Performance Profile and Award Competition reports. The PDF reader uses
  `hud2_b2/pop/CODE_YEAR.pdf` and `hud2_b2/CoC_*.pdf`. The first 20 cities require the archived text extracts. Use `hud2/` or `hud2_b2/` with `pop/CODE_YEAR.grid.txt`,
  `CoC_HIC_*.grid.txt`, `CoC_Perf_*.grid.txt` and `CoC_AwardComp_*.txt`.
  Grid files have `=== page N` headers and `label || cell | cell` lines.
  The matching `hud/` or `hud_b2/` text files supply count dates. Use
  `hud2_b2/System-Performance-Measures-Data.xlsx`, `census_b2/sub-est2025.csv`
  and `popest/co-est2025-alldata.csv`. The settings include local counts and notes
  where the HUD reports have gaps. Mesa and Aurora share other cities' areas.
- **HUD comparisons.** A local area can cross city boundaries. Some counts repeat
  an earlier night. In 2021 some areas counted only sheltered people. Safe Haven
  moves from transitional housing to emergency shelter in 2025. Awards are competition
  amounts. The workbook and profiles can disagree. New York's 2022 average time
  homeless is 290.58 days in the workbook and 149 in the profile. Indianapolis
  lacks 2015 beds because its two reports conflict.
- **Staff.** Use `aspep/YYYY_empst.txt` for 2017–25. Annual pay is March full-time
  payroll times 12 divided by full-time staff. The settings identify excluded flags
  and years. Minneapolis has projected 2025 staffing.
- **Schools.** Use `saipe/sdYY-STATE.txt`, `bea_rpp/MARPP_MSA_2008_2025.csv` and
  `schools_ccd/dirYEAR_DISTRICT.json` or `dirYEAR_ny.json`. The settings include
  enrollment and teacher counts transcribed from NCES for some districts.
  Pool the child counts before dividing. The metro price index covers a wider area.
- **NAEP.** Use the response files in `naep/` with 12-character filenames and a
  `result` array. The four scores receive equal weight. The standard error assumes
  independence. Comparisons use a 5% false discovery rate. Earlier decisions stay fixed. The next cutoff uses their rounded probabilities.
- **CPI.** Use `cpi_us_*.json`. October 2025 is missing. The annual mean uses the
  available months.
- **Jails.** Federal averages generally cover July–June. Local years often follow
  the calendar. Inmate days in the federal assistance program count everyone held.
  A single-day count stays separate from an annual average. Rates use county residents.
- **Nonprofits.** The input combines filings and city payment records with
  manual decisions about eligible organizations, filing selection and fee adjustments.
  Reconstruction requires the candidate lists and classifications as well as the filings.

## Costs

Use Census F-33 files for school spending and transit database totals for cost per trip and service hour. Officer rates require FBI employee counts and population for each agency. The local employee files cover 39 agencies. Retain the rates in `costs.json` for New York, Los Angeles, Chicago, Houston, Phoenix, Philadelphia, San Antonio, San Diego, Dallas, Fort Worth and Seattle unless the corresponding employee files are available.
