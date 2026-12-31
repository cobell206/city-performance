# New York data

Run from the repository root with Python 3.12 or later. The judge model also needs Node.
Set `RAW_DIR` to the input directory (default `data/raw`) and `OUTPUT_DIR` to the destination
(default `site/data`). The collectors read the inputs in `data/new_york` directly.

Run `python3 -m collect.new_york.NAME` with the script name below, omitting `.py`.
Follow the table from top to bottom. The first four scripts are independent. Only the
two commands with `--fetch` contact the network and write to `RAW_DIR`. Skip them when
the payment totals and XML are already present.

| Output                                      | Script                               | Inputs under `RAW_DIR`                                                                       | Agency and dataset                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `budget.json`                               | `budget.py`                          | `exp_YYYYMMDD.json`, `rev_YYYY.json` for 2016–26, `cpi_{2015,2020,2025}.json`                | NYC [expense mwzb-yiwb](https://data.cityofnewyork.us/d/mwzb-yiwb), [revenue ugzk-a6x4](https://data.cityofnewyork.us/d/ugzk-a6x4), [BLS CUURS12ASA0](https://data.bls.gov/timeseries/CUURS12ASA0)                                                                                                                                                                                                                                                                        |
| `crime.json`                                | `crime.py`                           | `crime/` JSON files listed below                                                             | NYPD [complaints qgea-i56i](https://data.cityofnewyork.us/d/qgea-i56i), [current 5uac-w243](https://data.cityofnewyork.us/d/5uac-w243), [arrests 8h9b-rp9u](https://data.cityofnewyork.us/d/8h9b-rp9u), [current uip8-fykc](https://data.cityofnewyork.us/d/uip8-fykc), [shootings 5ucz-vwe8](https://data.cityofnewyork.us/d/5ucz-vwe8), [dispatch d6zx-ckhd](https://data.cityofnewyork.us/d/d6zx-ckhd), [current n2zq-pubd](https://data.cityofnewyork.us/d/n2zq-pubd) |
| `homeless.json`                             | `shelter.py`                         | `homeless/` JSON files `daily_old`, `daily_new`, `herrc`, `address`, `mmr_street`, `mmr_dhs` | NYC [daily dwrg-kzni](https://data.cityofnewyork.us/d/dwrg-kzni), [daily k46n-sa2m](https://data.cityofnewyork.us/d/k46n-sa2m), [emergency centers jiwc-ncpi](https://data.cityofnewyork.us/d/jiwc-ncpi), [addresses ur7y-ziyb](https://data.cityofnewyork.us/d/ur7y-ziyb), [MMR rbed-zzin](https://data.cityofnewyork.us/d/rbed-zzin)                                                                                                                                    |
| `open.json`, `release.json`                 | `pretrial.py`                        | `pretrial/pretrial_2019_2025.zip`                                                            | [NYS DCJS pretrial release](https://criminaljustice.ny.gov/pretrial-release), August 2026 file, both CSV parts                                                                                                                                                                                                                                                                                                                                                            |
| `judges.json`                               | `judges.py` calls `judges_model.mjs` | `courts/2021.csv` through `courts/2025.csv`                                                  | [NY State Courts pretrial release](https://www.nycourts.gov/division-technology-court-research/pretrial-release-data), annual NYS for Web files                                                                                                                                                                                                                                                                                                                           |
| `payments/fyYYYY.json`                      | `payments.py --fetch`                | Optional cache `payments/pages/YYYY_START.json`                                              | [Checkbook NYC](https://www.checkbooknyc.com/api), Spending, contracts, FY2017–26                                                                                                                                                                                                                                                                                                                                                                                         |
| `np_index_YYYY.csv`, `990/EIN_OBJECTID.xml` | `tax_returns.py --fetch`             | `irs_eo_ny.csv`, annual payment totals                                                       | [IRS bulk data](https://www.irs.gov/charities-non-profits/tax-exempt-organization-search-bulk-data-downloads), NY master file, 2024–26 indexes and 990/990-EZ XML via [GivingTuesday](https://registry.opendata.aws/irs990/) or IRS archives                                                                                                                                                                                                                              |
| `nonprofits/new-york.json`                  | `nonprofits.py`                      | `payments/fy2017.json` through `fy2026.json`, `irs_eo_ny.csv`, `990/*.xml`                   | Checkbook and IRS above                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `units.json`                                | `unit_costs.py`                      | `mmr_units.json`, `mmr_resources.json` and the generated nonprofit file in `OUTPUT_DIR`      | NYC [MMR rbed-zzin](https://data.cityofnewyork.us/d/rbed-zzin), [resources 4qmi-txnk](https://data.cityofnewyork.us/d/4qmi-txnk)                                                                                                                                                                                                                                                                                                                                          |

## Input details

- **Budget.** Use June adopted snapshots in the calendar year before the fiscal year.
  Use `plan` for expenses, `y2` for revenue and `fundind_source_name` for the funding source. Exclude intra-city revenue. The [Comptroller’s table 13](https://comptroller.nyc.gov/reports/comments-on-new-york-citys-fiscal-year-2027-adopted-budget/)
  supplies the −$400 million FY2027 adjustment in `budget_adjustment.json`. Average July–June
  CPI, interpolating October 2025. FY2027 uses July–November 2026 only.
- **Crime.** Use January–September. Count complaints by report date, arrests by arrest date,
  shootings by incident date and dispatch events by incident date. In `crime/`, group the
  2006–25 complaint and arrest counts by year and offense into `complaints_js.json` and
  `arrests_js.json`. Add month for the 2026 `complaints_ytd.json` and `arrests_ytd.json`.
  Supply monthly 2025 counts in `complaints_2025m.json`. Group rape and sex crimes also by
  `law_cat_cd` and `pd_desc` in `sex_js.json` and `sex_detail_2026.json`. Use year and
  month for `shoot_ytd.json` (2006–26). Group dispatch by `typ_desc` in `calls_YYYY.json`
  (2018–26), keeping assault, larceny, burglary, robbery and shots fired. Aliases are
  `y`, `m`, `n` for year, month, count. Dispatch includes officer-initiated events.
  The rape definition changed in 2024. Petty theft arrest ratios start in 2014.
- **Shelter.** Group daily reports by month `m`, averaging total individuals `t`, single
  adults `s` and individuals in adult families `a`. The files switch in March 2021.
  December 2026 is partial. Use average daily overnight census for emergency centers,
  which end in October 2026. Use all-case address totals `i` by report date and borough.
  June MMR values are fiscal year totals. `shelter_counts.json` records [HOPE page 5](https://www.nyc.gov/assets/dhs/downloads/pdf/hope/hope-2026-results.pdf)
  and the [Council’s July 2026 report, page 4](https://council.nyc.gov/budget/wp-content/uploads/sites/54/2026/08/Asylum-Seekers-TC-Report-July-2026.pdf).
- **Courts.** Use lower-court arraignment year. Open cases use the top arrest charge
  and exclude direct higher-court arraignments. Releases include bail paid within five
  days. Only released cases contribute to 180-day rearrests. The judge model uses
  matched NYC local cases with decisions. It adjusts for case mix in 25 passes and
  uses the larger of independent and date-clustered standard errors. Judges need 500
  cases and violent-charge rates need 100. For a saved table use `judges.py --table PATH`.
- **Nonprofits.** Checkbook excludes subvendors and checks below $10,000. Keep
  organizations reaching $100,000 in any year. `np_decisions.json` holds
  payee classifications, EINs and groupings. The IRS master file uses subsection 03.
  XML selection favors the latest tax period, then filing day. Payments and most
  financial figures are in thousands. To rebuild totals from cached pages run
  `payments.py` without `--fetch` and use the resulting `OUTPUT_DIR/payments`
  as the payment input. `tax_returns.py` without the flag checks local index coverage.
- **Unit costs.** Use June `acceptedvalueytd` and the DOC expenditure row in
  `current_fy_projected_actual` (millions). The FY2026 district school price is missing.
  Charter prices divide city payments by enrollment. Jail prices omit centrally paid costs.
