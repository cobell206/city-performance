# How 100 US cities compare

Spending, crime, homelessness, jail, schools, costs and nonprofits in the 100 largest US cities, from public records.

![A 3D map of the lower 48 states with a stacked tower for each city showing total spending per resident, beside New York's figures](docs/images/map.jpg)

## What it shows

- **Compare** covers every topic but nonprofits. It opens on a 3D map with a tower for each city, and can show two rankings side by side instead. It also shows where one city stands on the topic’s main measures, draws the first measure over time and plots one against the other. The map moves cities that stand close together a little apart so that the towers fit, so positions are approximate. A browser that can’t draw in 3D opens on the rankings.
- **City pages** cover seven topics for each city: budget, nonprofits, homelessness, schools, costs, crime and jail.
- **New York** has more: the adopted budget by agency since 2017, ten years of payments to 2,367 nonprofits, shelter population, and what happens after arraignment.

![Two linked rankings of cities by total spending and by education spending per resident, with New York marked](docs/images/compare.jpg)

Every section title opens a card with its sources. Figures that can’t be compared fairly are shown without a rank. Years without a usable figure stay blank, except that missing local finance returns are [estimated from the years around them](docs/methods.md#spending).

![New York's page on release and rearrest, with cases flowing through a courthouse](docs/images/new-york.jpg)

## Run it

The page is plain HTML, CSS and JavaScript modules. It has no framework and no build step. Serving it needs Node 22.18 or later:

```sh
npm start        # http://localhost:8000
```

| Command                          | What it does                                                                                               |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `npm start`                      | Serves `site/`.                                                                                            |
| `npm run build`                  | Rebuilds the city files in `site/data/` from `data/`. Needs Python 3.12 or later and nothing else.         |
| `npm run test:data`              | Checks that the build gives exactly the committed files and that every city is complete.                   |
| `npm test`                       | Opens every page in headless Chrome at desktop and phone widths and works its controls, including the map. |
| `npm run lint`, `npm run format` | ESLint and Prettier, after `npm install`.                                                                  |

## How it fits together

```
agency downloads  →  collect/  →  data/  →  build.py  →  site/data/  →  site/
   (not in git)                 (checked inputs)          (what the page loads)
```

| Folder                               | Contents                                                                                                                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`site/`](site)                      | The page. `js/router.js` maps addresses to views, `js/city/` draws a city's topics, `js/compare/` the rankings and the map, and `js/new-york/` New York's own pages. `vendor/` holds three.js. |
| [`data/`](data)                      | Checked inputs by topic, the settings and reasons for each city, and the coast outline for the map.                                                                                            |
| [`builder/`](builder)                | One module per topic, and one that places the cities on the map, run by `build.py`.                                                                                                            |
| [`collect/`](collect)                | Scripts that turn the original downloads into `data/`: [cities](collect/cities), [New York](collect/new_york).                                                                                 |
| [`tests/`](tests), [`tools/`](tools) | Browser and data tests, the local server, and a tool that compares two copies of the site page by page.                                                                                        |

When a new city count is ready to publish, run `node tools/update-count.mjs` after the build. It updates the page metadata, package description and documentation from the built data.

To change a figure, edit the file in `data/`, run `npm run build` and commit both. Two parts need the original downloads, which are not in the repository:

- New York's own files (`budget`, `crime`, `homeless`, `judges`, `open`, `release`, `units` and `nonprofits/new-york`) are written straight to `site/data/` by [`collect/new_york`](collect/new_york).
- Seven of the city inputs can be regenerated from agency files with [`collect/cities`](collect/cities). The rest were assembled by hand from the sources they name.

The browser tests need Chrome; set `CHROME_PATH` if it isn't in the usual place. A push to `main` runs every check. If the repository variable `PUBLISH_SITE` is `true`, it then publishes `site/` to GitHub Pages, which must be set to deploy from GitHub Actions. The page loads one font from Google Fonts and nothing else from other sites.

## Sources and limits

The coast on the map is from [Natural Earth](https://www.naturalearthdata.com/), which is public domain, with the land and lake borders drawn by hand. Cities are placed at their longitude and latitude, then moved apart where towers would overlap.

Most figures come from the Census Bureau, the FBI, HUD, the Bureau of Justice Statistics, the National Center for Education Statistics, the Federal Transit Administration and IRS filings, with city, county and state records where federal ones fall short. [Methods](docs/methods.md) explains how each figure is made and lists the known gaps.

Some cautions that matter most:

- Cities differ in what they run. Spending combines the city, county, school and special districts that serve its residents, so totals are comparable but not identical in scope.
- The FBI advises against ranking cities by crime. Reporting and recording differ from place to place.
- Homeless and jail counts often cover a whole county.
- Data was collected in December 2026 and is not updated automatically.

## Third-party parts

The map is drawn with [three.js](https://threejs.org/) 0.187.0, which is under the MIT License. It is in `site/vendor/three.js`, with its license in `site/vendor/three.LICENSE`. The file is a minified bundle of the parts the map uses. To rebuild it, install `three@0.187.0` and `esbuild` in a scratch folder, save the names the map imports as `entry.js`, and bundle:

```sh
echo "export { BoxGeometry, Color, DirectionalLight, ExtrudeGeometry, GreaterDepth, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera, Scene, Shape, Vector3, WebGLRenderer } from 'three';" > entry.js
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=inline --outfile=three.js
```

Copy the result over `site/vendor/three.js`. The names must match the imports in `site/js/compare/map/`.

## License

The code is under the [MIT License](LICENSE). The data comes from the agencies named in each source card and keeps their terms. three.js keeps its own license, as above.
