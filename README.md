# Al Noor Reserve: interactive masterplan demo

A sales site for a fictional plotted development. Plain HTML, CSS and JavaScript. Nothing to build, no trackers, no outside requests.

**Demo project.** Al Noor Reserve, Noor Estates (demo), all plots, prices and figures are invented.

## Run it

It needs a web server, because browsers block data files on `file://`.

```
cd al-noor-reserve
npx serve            # or: python3 -m http.server 8080
```

## Host it

Upload the folder as it is. All paths are relative, so a domain, a subfolder or GitHub Pages all work.
For GitHub Pages: push to a repository, then Settings, Pages, deploy from branch `main`, folder `/ (root)`.

Link previews work best with a full address. In `index.html`, change `assets/og.jpg` to `https://your-domain/assets/og.jpg`.

## Put your own project in

| To change | Edit |
| --- | --- |
| Name, developer, colour, contact, currency, exchange rates, districts, visit slots, footer credit | `data/config.json` |
| Status, price, condition or handover of plots | `data/statuses.csv`, then `node scripts/import-csv.js` |
| The plots and the layout | `data/plots.json` |

**Quick updates.** Open `data/statuses.csv` in Excel or Google Sheets, change it, save as CSV and run `node scripts/import-csv.js`. You can also press "CSV export" on the site, edit that file and run `node scripts/import-csv.js path/to/file.csv`. If a row is wrong, the script says which one and changes nothing.

**Credit.** Set `"credit": { "show": false }` to remove the footer line.

**Live rebranding.** Add `?edit` to the address to change the name, colour and currency in front of a client. "Download config.json" saves the result.

**Exchange rates** are fixed demo numbers in `config.json`. They are not live.

### A plot in plots.json

`geo` is the centre of the plot in metres (`x` right, `y` down the page), `rot` its rotation in degrees and `front` the side the road is on (`1` or `-1`). `frontage_m`, `depth_m`, `setbacks_m`, `footprint_m2` and `storeys` drive the drawings and the 3D volume. `site` holds the coast, water, roads, parks and amenities. `site.bearingUp` is the compass direction of the top of the page.

`node scripts/make-plots.js` writes the demo community again from its fixed seed (run `node scripts/walk-times.mjs` after it). It **overwrites** `plots.json` and `statuses.csv`.

## Links to share

| Address | Opens |
| --- | --- |
| `#plan` | the masterplan |
| `#plot/LV-014` | one plot |
| `#filter/status=Available&district=LV,PG` | a filtered map (`#list/...` for the list) |
| `#filter/ids=LV-001,PG-003` | hand-picked plots |
| `#compare/LV-001,PG-003` | a comparison |

`?cur=INR` and `?units=m2` go before the `#`. "Copy link" adds them for you.

## Keeping the view clear

- **Filters** open from one button. What is active shows as small chips that can be removed one at a time.
- **A plot opens as a slim bar.** "Details" opens a 316 px side panel with tabs, and the arrows icon shows everything. The browser remembers the size last used.
- **Hide text** (the eye button, or the H key) leaves only the scene. Press H or Esc to bring it back. The button beside it is full screen.
- The camera always centres the plot in whatever space is free.

## Exploring (js/explore.js)
The Explore button opens walking, slow circling, a guided tour, the time slider, measuring and Save picture. With a plot open it also offers the view from each floor, walking routes, an example home on an empty plot, or example rooms in a finished one. Links keep the design and the hour: `#plot/PG-003/design=2-3-0-1&time=18.5` (style, storeys, walls, pool). Room pictures are in `assets/inside/`. If you move roads or plots, run `node scripts/walk-times.mjs` so the listed walking distances match the drawn routes.

## How the 3D world is made

There are no 3D model files. When the page opens it reads `plots.json` and builds every home, tree and street in code. Surfaces, plants, skies and the rooms behind the windows use generated pictures kept in `assets/tex/` (about 2 MB; phones load the `-s` files, about 620 KB):

- `js/build.js`: terrain, ground surfaces, planting, landmarks, the town across the highway, the invented skyline, and the routes for people, cars and boats
- `js/buildings.js`: 6 villa, 4 townhouse and 3 marina designs, building sites and nearly finished homes. Every building stays inside its plot's footprint and storeys
- `js/models.js`: palms, trees, shrubs, cars, yachts, people and furniture
- `js/vehicles.js`: vehicle outlines measured from the four-view pictures
- `js/textures.js`: loads the picture sheets and makes the remaining surfaces
- `js/shaders.js`, `js/world.js`, `js/gl.js`: a small WebGL2 renderer written for this project. **Three.js, GSAP and Lenis are not used**, so there is no `js/vendor/` folder

What a plot shows depends on its `condition`: *Ready* is a finished home with a garden; *Under construction* is a concrete frame, or for some plots a nearly finished home behind scaffolding; *Infrastructure in progress* is earthworks; *Vacant & serviced* is a pegged plot with a sign.

**Speed.** Near things are drawn in full detail and far things simply. Phones and laptops with built-in graphics start at a lighter level. If frames are still slow, the page lowers resolution, shading, reflections and edge smoothing in steps, then moves to the 2D plan. Without WebGL2 the 2D plan is used from the start.

| Address | What it does |
| --- | --- |
| `?3d=0`, `?3d=1` | force 2D or 3D |
| `?q=high`, `?q=mid` | force a quality level |
| `?fps` | show the frame rate |

## Files

```
index.html          page
css/style.css       all styles, including print
js/core.js          state, filters, links, money, payment plans
js/ui.js            filters, list, plot panel, dialogs, printable sheets
js/app.js           loading, views, map gestures, story camera, ?edit
js/plan2d.js        2D plan          js/draw.js   small drawings
js/world.js         3D renderer      js/build.js, buildings.js, models.js, textures.js, shaders.js, gl.js   the 3D world
data/               config.json, plots.json, statuses.csv
scripts/            make-plots, walk-times, import-csv, render-images, check
assets/             fonts (open licences alongside), pictures
```

`scripts/render-images.js` remakes the pictures and `scripts/check.js` runs the end-to-end checks. Both need Playwright.
