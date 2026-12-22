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

`node scripts/make-plots.js` writes the demo community again from its fixed seed. It **overwrites** `plots.json` and `statuses.csv`.

## Links to share

| Address | Opens |
| --- | --- |
| `#plan` | the masterplan |
| `#plot/LV-014` | one plot |
| `#filter/status=Available&district=LV,PG` | a filtered map (`#list/...` for the list) |
| `#filter/ids=LV-001,PG-003` | hand-picked plots |
| `#compare/LV-001,PG-003` | a comparison |

`?lang=ar`, `?cur=INR` and `?units=m2` go before the `#`. "Copy link" adds them for you.

## How the 3D world is made

There are no 3D model files. When the page opens, `js/build.js` reads `plots.json` and makes:

- the terrain and shoreline, from the distance to the water shapes
- the ground picture (roads, sand, lawns, plot surfaces), painted once on a canvas
- a building per plot from its footprint, storeys and condition: finished, a concrete frame, earthworks or empty
- palms, trees, lamps, boats, the quiet town behind and an invented skyline

`js/world.js` draws it with `js/gl.js`, a small WebGL2 layer written for this project. **Three.js, GSAP and Lenis are not used**, so there is no `js/vendor/` folder. The 2D plan, drawings, list and sheets read the same data.

If frames are slow the scene lowers its resolution, then reflections, then edge smoothing, and finally moves to the 2D plan. Without WebGL2 the 2D plan is used from the start. `?3d=0` forces 2D and `?3d=1` forces 3D.

## Files

```
index.html          page
css/style.css       all styles, including print
js/core.js          state, filters, links, money, payment plans
js/ui.js            filters, list, plot panel, dialogs, printable sheets
js/app.js           loading, views, map gestures, story camera, ?edit
js/plan2d.js        2D plan          js/draw.js   small drawings
js/world.js         3D renderer      js/build.js  3D geometry
js/ar.js            Arabic text
data/               config.json, plots.json, statuses.csv
scripts/            make-plots, import-csv, render-images, check
assets/             fonts (open licences alongside), pictures
```

`scripts/render-images.js` remakes the pictures and `scripts/check.js` runs 70 checks. Both need Playwright.

Arabic uses the visitor's own Arabic font when there is one, with DejaVu Sans as the built-in fallback. Have a native speaker read `js/ar.js` before using it with clients.
