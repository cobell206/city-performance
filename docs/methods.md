# How 100 US cities compare

## Spending

Census finance data come from the Historical Finance Database for 2006–11 and individual government files for 2012–24. The total adds city spending to residents’ shares of county, school, college and special district spending. For counties, the share is the fraction of residents living in the city.

Counting only direct spending avoids double counting transfers. Water, power, pensions and transit generally fall outside the total. New York and San Francisco include transit they run themselves.

The collector converts each government’s returns to 2024 dollars using the national consumer price index. For a missing return between two reported years, it estimates each amount along a straight line between them. At either end it uses the nearest reported year. It then applies the city’s share and divides by that year’s Census population. Changes since 2013 exclude inflation. Revenue excludes borrowing. Debt is the year-end balance.

San Diego’s 2019 college figure is the midpoint of 2018 and 2020. The settings exclude 11 government-years across seven cities from this process. Counting all estimates requires raw returns.

Washington, DC has state responsibilities, so its total and several other lines are unranked. New York’s street spending is incomplete from 2022. Changes across that break are blank.

## Crime

Annual counts usually sum monthly reports from the FBI Crime Data Explorer. Police and state records supply checks and replacements. Counts cover reported offenses regardless of arrest.

Violent crime includes murder, robbery and aggravated assault. Property crime includes burglary, theft and car theft. Major crime combines both. Missing components leave totals blank. Rape and shooting victims appear separately. The federal rape series starts in 2017 after a definition change.

Rates divide reports by the population the police department serves and multiply by 100,000. In 2024 Las Vegas police served 1.7 million people. The city had 0.68 million residents. Changes since 2019 use counts. The FBI warns against ranking cities by crime. Commuting, reporting habits and police recording practices affect the order.

A dash marks a disputed change. The counts and their rates stay visible. A dispute can affect one offense and one starting year. It also blocks the total when it reverses the direction of the change. Jersey City compares only years from 2025 after an audit found recording errors.

Preliminary 2026 comparisons use matching months. Indianapolis’s 2025 aggravated assaults are blank because the final months were incomplete and local definitions differed.

## Homelessness

The US Department of Housing and Urban Development (HUD) publishes local counts, usually for one January night. Weather and survey methods affect outside counts.

Rankings use the latest full count of people in shelters and outside. Rates use the count area’s 2025 population, often countywide, per 10,000 residents. A figure carried forward from an earlier survey does not count as a new outside count. The 2021 outside counts for Boise, Richmond and Cape Coral come from local population reports. Boise’s count was partial. The 2021 group breakdowns cover shelters only and are omitted. Separate surveys can give the same result, as in Greensboro in 2024 and 2025.

The change in people compares the latest full count with 2019 or the last earlier full count. A change in coverage between those dates leaves the comparison blank. In Portland, Multnomah County added people from service records in 2025.

HUD service records track returns to homelessness within two years of leaving for permanent housing. People outside the system are missing.

## Jail

Federal figures come from the Bureau of Justice Statistics through 2010. Later figures use inmate days reported for the State Criminal Alien Assistance Program, covering everyone held regardless of citizenship. State and local agencies also supply counts.

Rates show the average number held each night per 100,000 residents. They use July Census estimates, usually countywide. Federal years end in June. Local years usually end in December. Hollow dots mark unranked single-day counts.

Cities without a yearly average from 2021 onward have no rank. The change in people uses the 2019 average or the last earlier average. If coverage changed after 2019, the new series must start with an average by 2022. Baltimore starts in 2021 after adding a facility. Boise starts in 2021 when Ada County switched to calendar years. Tucson starts in 2023, too late for a change. The comparison table excludes baselines before 2017 except in Denver and Boston.

## Schools

The National Assessment of Educational Progress (NAEP) samples students in urban districts. Scores average reading and math in grades 4 and 8. Bars show sampling uncertainty. Ties indicate no statistically significant difference.

Only 2024 scores rank. Memphis and Fresno show earlier results. Charter coverage varies by district. Family income also matters, so scores alone cannot measure school quality.

The Census Bureau supplies current spending per pupil and district child poverty. Each city shows its latest poverty estimate with the year. The National Center for Education Statistics supplies pupils per teacher. To adjust spending for local prices, divide by the Bureau of Economic Analysis metro price index divided by 100.

## Costs

School costs use Census district spending. Phoenix, San Jose, Indianapolis and Bakersfield pool districts. Los Angeles starts in 2019 after student counting changed. Columbus starts in 2022 when payments to other systems stopped being subtracted.

The National Transit Database supplies operating costs per trip or service hour. Rail covers subway and light rail.

Annual pay equals March pay per full-time worker in the Census survey times 12. Overtime and back pay count. Benefits are excluded. San Jose’s unreliable pay figures are blank. Minneapolis’s staffing table is omitted because Census estimates used other governments.

City charts use each year’s dollars. Comparisons adjust for inflation using the Bureau of Labor Statistics national consumer price index.

## Nonprofits

Outside New York, IRS Form 990 returns cover groups based in or mainly serving the city. Public funding combines government grants and identifiable fees, including charter school payments per pupil. Contracts reported as program income may be missed.

Each group appears once, with at least $1 million in public funding on its newest return ending in 2023 or later. There is no limit on list length. We include groups responsible for arranging regional services. Totals can count the same money twice when these groups pay listed providers. Hospitals, universities, research institutes, grant makers and mainly national groups are excluded. Returns cover different years. Top pay includes benefits and one-time payments for continuing staff.

We count a school network’s full return once. We assign it to another of the 99 cities only when more than half its pupils attend there. If pupil counts are unavailable, we use the same test for campuses. We count all locations, including those outside the 99. Otherwise we keep the filing city only if it is covered and the network operates a campus or its head office there. “Schools in several cities” marks these networks. We exclude schools with no campus in any covered city. A mailing address alone does not qualify.

## New York’s own pages

NYC Open Data supplies adopted budgets. Actual spending can differ. Inflation adjustments use metro prices. The Mayor’s Management Report supplies service costs. Jail cost divides Correction Department spending by average custody, excluding centrally paid costs. The fiscal 2026 district school price is missing.

City shelter reports give monthly averages of daily occupancy. The headline covers Homeless Services shelters. The chart adds emergency centers when available.

NYPD charts compare January through September. Arrests per 100 reports equal arrests divided by reports in that period, multiplied by 100. Arrests can concern earlier crimes. The rape definition widened in 2024, breaking the trend.

Checkbook NYC counts city contract payments of at least $10,000. Groups must reach $100,000 in a fiscal year. Subcontracted money stays with the payee. IRS returns supply pay and expenses.

State pretrial records count cases. Releases include bail paid within five days. Rearrests cover released cases for up to 180 days, ending sooner if the case closes. One person can appear repeatedly.

## Mayors

City offices, Wikipedia and news reports supply term dates. Charts omit interim terms under three months. Timing alone cannot establish cause.

## Map

The map draws one tower for each city and one measure at a time. A tower’s height is proportional to the measure’s size, so a tower twice as tall stands for twice the figure. Total spending is split into bands by group. A change shows up in one color and down in another, with height for the size of the change. Test scores would look alike on a scale from zero, so their towers start below the lowest score, and the legend gives the start value. A faded tower has a figure that is not ranked. A flat tower has no figure.

Each city starts at the longitude and latitude in `data/settings.json`. The mainland uses an Albers equal-area projection. Alaska and Hawaii appear southwest of the mainland at smaller scales. Alaska omits the far Aleutians. Oahu is enlarged to hold a tower. The same tower width and height scale apply everywhere.

The coast comes from Natural Earth. The outlines are simplified. Land and lake borders are drawn by hand.

The build tries nearby positions on a grid, then moves towers closer in smaller steps. It gives the most weight to keeping the largest city in each group in place. Every tower must fit on land with a gap to its neighbors. Cities in a group keep their east–west or north–south order when they differ by at least 5 km in that direction. Diagonal pairs also keep both directions when the smaller offset exceeds half the larger one. Positions are approximate.

## Rules used everywhere

- Dotted lines connect available years across blanks. Spending totals can include estimates for missing Census returns.
- A police count replaces an FBI count only when the federal figure is missing or clearly incomplete and the local measure is comparable. For individual replacements, a difference under 9% usually leaves the FBI count in place. Some cities restrict replacements to missing months. Others use a consistent local series once the sources agree.
- Shared counts rank once. Phoenix represents Mesa for homelessness and jail. Denver represents Aurora for homelessness. Los Angeles represents Long Beach for jail.
- Changes require comparable years. Boundaries, definitions and coverage can affect which years qualify.
- Spending figures flagged for incomplete or conflicting data remain visible without a rank. A dash replaces a change involving a flagged year. Hover or tap for the reason.

## Known gaps

- Tucson’s incomplete 2025 crime reports leave all annual counts and the 2026 comparison blank. Tampa shows only murder for 2025. Its comparison skips January, March and May in both years because reporting was incomplete.
- Oakland uses California assault victim and car theft counts from 2022. Local incident counts differ. No federal 2026 figures were sent.
- Milwaukee uses police robbery, assault, theft and car theft counts from 2011. Assaults are blank for 2007 through 2010. Incomplete months rule out a 2026 comparison.
- Tulsa changed how police record offenses, so its 2026 comparison is blank.
- Oakland debt combines water and sewer borrowing. Washington’s figures exceed its audits. Both series are omitted.
- Virginia Beach lists only seven nonprofits. Their funding cannot establish a citywide total.
- NAEP covers only 26 of the 100 cities in 2024.
- New York State court data covers 185 judges with at least 500 decisions in 2021 through 2025. Violent-charge rates require 100 cases. The model adjusts for case mix, but assignment may differ by shift or court part. Only the first rearrest is recorded. Killings cannot be isolated.
