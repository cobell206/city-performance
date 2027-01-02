# How 100 US cities compare

**See it live: [cobell206.github.io/city-performance](https://cobell206.github.io/city-performance/)**

Spending, crime, homelessness, jail, schools, costs and nonprofits in the 100 largest US cities, from public records.

[![A 3D map of the US with a stacked tower for each city showing total spending per resident, beside New York's figures](docs/images/map.jpg)](https://cobell206.github.io/city-performance/)

## Data, not conclusions

This project presents public figures. It doesn’t say why cities differ, which city is run well or what anyone should do about it. One chart goes further than that: New York’s rearrest page estimates the effect of releasing 100 more people, and shows the range of uncertainty around it.

- **A rank is an order, not a grade.** It lists cities from the highest figure to the lowest. It doesn’t say the figures were gathered alike: crime reporting differs by place, and some figures are shown without a rank when they can’t be compared.
- **Timing isn’t cause.** Some charts mark when each mayor took office. A change during a term doesn’t show that the mayor caused it.
- **Colors are a reading aid.** Green and red mostly mark changes usually seen as better or worse, such as fewer or more reported crimes. They don’t explain the change.
- **Comparison lines give context.** Some charts set a figure beside a median, private-company pay or, for New York judges, the rate expected from similar cases. A gap has many possible reasons, including ones the data can’t show.

## What it shows

- **Compare** covers every topic but nonprofits. It opens on a 3D map with a tower for each city, or shows two rankings side by side. It also shows where one city stands on the topic’s main measures, draws the first measure over time and plots one against the other.
- **City pages** cover seven topics for each city: budget, nonprofits, homelessness, schools, costs, crime and jail.
- **New York** has more: the adopted budget by agency since 2017, ten years of payments to 2,367 nonprofits, shelter population, and what happens after arraignment.

![Two linked rankings of cities by total spending and by education spending per resident, with New York marked](docs/images/compare.jpg)

![New York's page on release and rearrest, with cases flowing through a courthouse](docs/images/new-york.jpg)

## Sources and limits

Most figures come from the Census Bureau, the FBI, HUD, the Bureau of Justice Statistics, the National Center for Education Statistics, the Federal Transit Administration and IRS filings, with city, county and state records where federal ones fall short. Every section title on the page opens a card with its sources. [Methods](docs/methods.md) explains how each figure is made and lists the known gaps.

- **Cities differ in what they run.** Spending combines the city, county, school and special districts that serve its residents, so totals are comparable but not identical in scope.
- **The FBI advises against ranking cities by crime.** Reporting and recording differ from place to place.
- **Homeless and jail counts often cover a whole county.**
- **Some figures are estimates or missing.** Years without a usable figure stay blank, except that missing local finance returns are [estimated from the years around them](docs/methods.md#spending).
- **Places on the map are approximate.** Towers that would overlap are moved apart.
- **The data is a snapshot.** It was collected in December 2026 and January 2027 and is not updated automatically.

## Run it

The page is plain HTML, CSS and JavaScript modules, with no framework and no build step. Serving it needs Node 22.18 or later:

```sh
npm start        # http://localhost:8000
```

[Development](docs/development.md) covers the folders, the tests, changing a figure and publishing.

## License

The code is under the [MIT License](LICENSE). The data comes from the agencies named in each source card and keeps their terms. The map is drawn with [three.js](https://threejs.org/), under its own [MIT License](site/vendor/three.LICENSE), and its coast is from [Natural Earth](https://www.naturalearthdata.com/), which is public domain.
