# Development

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

| Folder                                     | Contents                                                                                                                                                                                       |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`site/`](../site)                         | The page. `js/router.js` maps addresses to views, `js/city/` draws a city's topics, `js/compare/` the rankings and the map, and `js/new-york/` New York's own pages. `vendor/` holds three.js. |
| [`data/`](../data)                         | Checked inputs by topic, the settings and reasons for each city, and the coast outline for the map.                                                                                            |
| [`builder/`](../builder)                   | One module per topic, and one that places the cities on the map, run by `build.py`.                                                                                                            |
| [`collect/`](../collect)                   | Scripts that turn the original downloads into `data/`: [cities](../collect/cities), [New York](../collect/new_york).                                                                           |
| [`tests/`](../tests), [`tools/`](../tools) | Browser and data tests, the local server, and a tool that compares two copies of the site page by page.                                                                                        |

## Change a figure

To change a figure, edit the file in `data/`, run `npm run build` and commit both. Two parts need the original downloads, which are not in the repository:

- New York's own files (`budget`, `crime`, `homeless`, `judges`, `open`, `release`, `units` and `nonprofits/new-york`) are written straight to `site/data/` by [`collect/new_york`](../collect/new_york).
- Seven of the city inputs can be regenerated from agency files with [`collect/cities`](../collect/cities). The rest were assembled by hand from the sources they name.

When a new city count is ready to publish, run `node tools/update-count.mjs` after the build. It updates the page metadata, package description and documentation from the built data.

## Test and publish

The browser tests need Chrome; set `CHROME_PATH` if it isn't in the usual place.

A push to `main` runs every check. If the repository variable `PUBLISH_SITE` is `true`, it then publishes `site/` to GitHub Pages, which must be set to deploy from GitHub Actions. The page loads one font from Google Fonts and nothing else from other sites.

## Rebuild three.js

The map is drawn with [three.js](https://threejs.org/) 0.187.0, which is under the MIT License. It is in `site/vendor/three.js`, with its license in `site/vendor/three.LICENSE`. The file is a minified bundle of the parts the map uses. To rebuild it, install `three@0.187.0` and `esbuild` in a scratch folder, save the names the map imports as `entry.js`, and bundle:

```sh
echo "export { BoxGeometry, Color, DirectionalLight, ExtrudeGeometry, GreaterDepth, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera, Scene, Shape, Vector3, WebGLRenderer } from 'three';" > entry.js
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=inline --outfile=three.js
```

Copy the result over `site/vendor/three.js`. The names must match the imports in `site/js/compare/map/`.
