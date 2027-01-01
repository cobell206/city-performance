# City comparison data

These JSON files supply the figures, notes and sources for the city comparison. Most files use the city IDs in `settings.json`, with annual arrays in chronological order and `null` for missing values.

## Published files

Run `python3 build.py` from the repository root to produce `site/data/cities.json`, `site/data/map.json`, `site/data/sources.json` and one file per city except New York under `site/data/nonprofits/`.

The [New York collectors](../collect/new_york/README.md) produce the other eight files in `site/data/`. They write `budget.json`, `crime.json`, `homeless.json`, `judges.json`, `open.json`, `release.json`, `units.json` and `nonprofits/new-york.json`. Their local inputs include the budget adjustment, shelter counts and payee decisions in `data/new_york/`.

The [city collectors](../collect/cities/README.md) use the settings in `data/collect/` to prepare inputs for the build. The [methods](../docs/methods.md) explain the comparisons.

## City settings

The order of entries in `settings.json` sets the page order. Each entry gives the city `name`, its `location` as `[longitude, latitude]` for the map and an optional `display` label. Add `"inset": "alaska"` or `"inset": "hawaii"` beside `location` for those states. Leave it out for the mainland. A `reason` explains a choice. Each `omitYears` entry names a series and the years to withhold.

For crime, `crimeStart` gives the first comparable year for the whole series. Use `omitChange` for a disputed change to 2025. Each entry gives an `offense` code, a `since` year (2019 or 2024) and a short `reason`. Use `ALL` for the six-crime total. A separate entry is needed for each affected comparison. Counts and rates remain visible. `policeCountsDiffer` adds a warning under the changes.

| Topic                 | Fields                                                                                                                                                                                                                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spending              | `uncertain` flags years by spending item or revenue source. `definitionChanges` marks the first year of a new definition. `unranked` excludes lines from rankings. `note` supplies page text and `order` sorts flags.                                                                         |
| Crime                 | `fbiAgency` identifies the agency. `annualCountsThrough` and `allowZeroMurderMonths` allow confirmed annual counts. `keepFbi` retains FBI counts for listed years or all years if empty. `fillGaps` restricts substitutions. `replaceCounts` overrides specific years.                        |
| Police coverage       | `policePopulation2019` scales city populations to the police area for missing years. `widerPoliceArea` and `skipPopulationCheck` allow different boundaries.                                                                                                                                  |
| Crime comparisons     | `comparisonMonths` selects matching months. `omitComparison` excludes offenses. `localComparison` uses local totals. `includeShootings` and `shootingLabel` control victim counts.                                                                                                            |
| Homelessness and jail | `homelessArea` names the area, with 0 for city limits. `homelessPopulation` overrides its population. `countStart` and `groupsStart` set first years. `homelessBaseline` and `jailBaseline` mark coverage changes. `shareHomeless`, `shareJail` and `shareBoth` reuse another city’s series.  |
| Schools and staff     | `district` labels the system. `poolDistricts` identifies pooled spending. `schoolStart`, `testStart` and `povertyStart` set first years. `expectedSchoolCost2024` checks spending per pupil. `estimatedStaff` suppresses projected staffing. `payExceptions` retains selected jobs and years. |
| Mayors                | `mayorTerms` replaces the full list. `firstMayor` adds a term. `omitMayors` skips names. `mergeConsecutiveTerms` combines adjacent terms. `mayorNames` replaces labels in order.                                                                                                              |

`shareSchools` names the city that represents the district. It supplies spending per pupil, teaching costs, district statistics and national test results. `shareTransit` names the city that represents the transit agency. It supplies bus, rail, paratransit and hourly bus costs. Each value is a city ID. Henderson uses `"las-vegas"` for both. Aurora uses `"denver"` for transit. These settings do not affect city payroll or budget totals.

Only the owner enters ranks, medians and test pairs. Other cities show the figures with a reason. School, transit and pay figures more than three years behind the newest observation for that measure have a year but no rank.

## Map

`map.json` stores simplified Natural Earth coastlines as rings of `[longitude, latitude]` pairs. The mainland uses `outline` and `islands`. Each entry in `insets` has its own `rings`, Albers `origin` and `parallels`. The `scale` shrinks the land. The `offset` places it on the map. Hawaii uses `firstRingScale` to enlarge Oahu. The build rejects a city outside its assigned land.

One mainland unit is 100 km. A tower is 0.55 units wide. Its entire base must fit on land. Centers must differ by at least 0.60 units on one axis. The build searches a grid for short moves and refines them in smaller steps. Run `python3 -m builder.places` to print the moves at mainland scale.

## Spending and prices

`money.json` contains Census finance figures for 2006–2024. `city_population` counts residents. Spending, revenue and debt are in 2024 dollars per resident. Spending columns ending in `_city`, `_cnty`, `_schl` and `_spec` give the city, county, school and special district contributions to the unsuffixed total.

`cpi.json` contains the Bureau of Labor Statistics US city average consumer price index by year for 2013–2025. Each array runs from January through December. The annual mean uses available months.

`costs.json` uses dollars of each year for costs. Sources include the Census Bureau, Federal Transit Administration and FBI.

| Fields                | Years     | Unit                                                       |
| --------------------- | --------- | ---------------------------------------------------------- |
| `school`, `teach`     | 2013–2024 | Dollars per pupil for all current spending and instruction |
| `bus`, `rail`, `para` | 2015–2025 | Dollars per bus, rail or paratransit trip                  |
| `hour`                | 2015–2025 | Dollars per bus service hour                               |
| `officers`            | 2006–2025 | Officers per 10,000 people served                          |

`staff.json` uses the Census payroll survey. Each job category has full-time `employees` in 2017 and 2025 and annualized `pay` in dollars. The pay series for all workers, sworn police and firefighters also cover the intervening years.

## Crime

`fbi.json` contains December police populations and monthly offense counts for 2006–2025 from the FBI Crime Data Explorer. Each year runs from January through December. Rape starts in 2017.

`crime.json` records checks against police and state reports by offense and year. A `verdict` of `ok` accepts the FBI series, `blank` marks a gap and `replace` supplies a sourced `replacement`. City settings can override these decisions. The file also contains monthly comparisons for 2025 and 2026, Seattle police totals and shooting victim counts.

| Code  | Offense             |
| ----- | ------------------- |
| `HOM` | Murder              |
| `ROB` | Robbery             |
| `ASS` | Aggravated assault  |
| `BUR` | Burglary            |
| `LAR` | Theft               |
| `MVT` | Motor vehicle theft |
| `RPE` | Rape                |

## Homelessness

`verifiedOutside2021` in city settings allows a locally verified 2021 outside count. Group figures for 2021 still cover shelters alone and stay hidden.

`homelessness.json` combines local Continuum of Care reports from HUD with Census populations. `areaCode` identifies the reporting area. `population` gives its 2025 population.

| Field                      | Contents                                                                                                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `counts`                   | One-night counts of people. `es` is emergency shelter, `th` transitional housing and `un` outside. `repeated` and `outsideRepeated` flag repeated totals or outside counts. |
| `groups`, `beds`, `awards` | People by group, beds by housing type and grant dollars for 2007–2025.                                                                                                      |
| `outcomes`                 | Housing outcomes for 2015–2024. Rates are fractions, time homeless is in days and `profile` holds comparison figures from local reports.                                    |

## Jail

`jail.json` lists county codes, annual Census populations for 2006–2025 and counts by year. Each count gives the number of people and the reporting `period`. The `average` flag distinguishes daily averages from single-day counts. The `federal` flag identifies federal data.

`jail-sources.json` lists titles, publishers and URLs in that order. Each `source` in `jail.json` is a zero-based index into this list.

## Schools

`schools.json` gives annual district child poverty percentages for 2013–2025, the 2024 metropolitan price index with the national average at 100 and pupils per teacher with the reporting year. Sources are the Census Bureau, Bureau of Economic Analysis and National Center for Education Statistics.

`naep.json` contains district, national and large-city results from the National Assessment of Educational Progress. The `scores` entries give scores and standard errors in points and percentages at or above basic and proficient levels for reading and math in grades 4 and 8. `income2024` splits scores by economic disadvantage. `pairs2024` lists two districts and whether their difference is statistically significant.

## Nonprofits

`nonprofits.json` lists selected IRS Form 990 returns by city outside New York. Each city has a `returns` array. Dollar amounts are in thousands of dollars for the filing period unless specified.

| Key | Meaning                                                                                                                                                | Unit or format                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| `n` | Organization name                                                                                                                                      | Text                              |
| `e` | Employer identification number                                                                                                                         | Nine-digit string                 |
| `p` | Purpose category                                                                                                                                       | Text                              |
| `d` | Tax period end                                                                                                                                         | YYYY-MM                           |
| `g` | Government grants                                                                                                                                      | Thousands of dollars              |
| `f` | Public fees and other identified government payments                                                                                                   | Thousands of dollars              |
| `c` | Total public funding, `g` plus `f`                                                                                                                     | Thousands of dollars              |
| `u` | Public funding as a share of revenue                                                                                                                   | Whole percent                     |
| `r` | Total revenue                                                                                                                                          | Thousands of dollars              |
| `x` | Total expenses                                                                                                                                         | Thousands of dollars              |
| `s` | Employees                                                                                                                                              | People                            |
| `t` | Highest total pay among continuing staff                                                                                                               | Thousands of dollars              |
| `q` | Salary and bonus used for the pay comparison                                                                                                           | Thousands of dollars              |
| `m` | Expenses for executives, other staff, buildings, outside services and everything else, in order. A null first entry means the second covers all staff. | Thousands of dollars per category |
| `k` | Contractors, each with name, service and payment                                                                                                       | Text, text, thousands of dollars  |

Other fields include `sur` for revenue less expenses and `na` for year-end net assets, both in thousands of dollars. `ex` is executive spending divided by total expenses, expressed as a fraction. `cy` gives city payments by fiscal year in thousands of dollars.

Each `pl` entry gives a leader’s name, title, total pay in thousands of dollars, former staff flag and related payer code. The last code is 0 for no related payment, 1 for related payment and 2 for partial related payment. `aff` flags related pay at the organization level. `nt` explains pay or funding.

An `adjustment` adds `add` to fees and recalculates funding and its share. An optional `period` must match `d`. The builder copies an adjustment’s `note` to `nt`. The `why` field documents the calculation.

Entries marked `additional` have a `fundingReason` and sometimes a `fundingSource`. The builder applies corrections before selecting returns ending in 2023 or later with at least $1 million in public funding. It sorts the full list by public funding and checks that each EIN appears in only one city. Exclude closed groups. Check schools against campus directories. Omit groups with no campus in the 99 cities. Move a school to another covered city only for a strict majority of all pupils, using campuses if enrollment is unknown. Otherwise require a campus or an operating head office in the covered filing city. Set `multiCity` to true for networks retained there with schools in several cities. Include regional service managers and flag those in the top ten in the city note. Their payments to listed providers can count twice.

## Mayors, notes and sources

`mayors.json` pairs names with term start dates from city offices, Wikipedia and news reports.

`notes.json` supplies page text by city and topic. The underscore key supplies defaults.

`sources.json` contains an ordered `registry` of titles, publishers and URLs. Registry order determines the numeric indexes. The `shared` section supplies default citations. City sections add data links, further reading under `more` and exclusions under `drop`. A `covers` label describes the information a citation supports.
