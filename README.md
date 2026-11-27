# sicarius.ch

The Sicarius website: a static site with no build step for the page itself. GitHub Pages serves it as-is.

```
index.html            the page
assets/css/site.css   styles (change --accent to re-skin)
assets/js/            site.js (nav, reveals), viewer.js (3D product viewers), mesh-scene.js (Spider Mesh scene)
assets/models/*.glb   web-ready 3D models, generated, committed
assets/img/           web-ready images, committed
tools/                build-models.mjs (OBJ → GLB)
obj/  img/            private source files, not committed (see .gitignore)
```

## Preview locally

The 3D models are loaded with `fetch`, so you need a local web server. Opening the file directly won't work.

```sh
npm run serve          # → http://localhost:8000
```

Add `?draft` to the URL (`http://localhost:8000/?draft`) to outline the placeholder copy that still needs replacing.

## Updating a 3D model

The CAD exports (`obj/*.obj`) stay on your machine. Only the optimized `.glb` files are published.

1. Export the OBJ from CAD into `obj/`, keeping the same file name.
2. Build:
   ```sh
   npm install            # first time only
   npm run models         # all models
   npm run models -- tripwire   # just one
   ```
3. Check it with `npm run serve`, then commit `assets/models/*.glb`.

The build converts to glTF, removes normals/UVs (the site recomputes them), welds and simplifies the mesh, rotates it to Y-up, and applies meshopt compression. Per-model settings are in the `MODELS` table at the top of [tools/build-models.mjs](tools/build-models.mjs):

| field   | meaning |
|---------|---------|
| `src`   | OBJ in `obj/` |
| `out`   | GLB written to `assets/models/` |
| `up`    | up-axis of the CAD export: `'y'` or `'z'` |
| `ratio` | fraction of triangles to keep (`1` = all). Lower it if the file is too big; raise it if surfaces look lumpy |
| `error` | maximum allowed shape deviation, as a fraction of model size |

Aim for under ~1 MB per model. To add a new sensor, add a row to the table, then reference the GLB from `index.html`:

```html
<div class="viewer" data-model="assets/models/new.glb"> … </div>
```

The 3D-viewer markup in the Lurker and Tripwire sections of `index.html` is a template you can copy for this.

## Updating the hero photo

Originals go in `img/` (not committed). Publish a resized copy with the camera metadata removed:

```sh
convert img/photo.jpg -auto-orient -strip -resize 2400x -quality 78 -interlace Plane assets/img/hero.jpg
convert img/photo.jpg -auto-orient -strip -resize 1200x -quality 78 -interlace Plane assets/img/hero-1200.jpg
```

## Deploying (GitHub Pages)

1. Push to GitHub.
2. Go to **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, and select `main` with folder `/ (root)`.
3. Every push to `main` then redeploys within a minute or two.

For a custom domain (e.g. `sicarius.ch`), enter it under **Settings → Pages → Custom domain** and set the DNS records GitHub shows you. This creates a `CNAME` file in the repo.

Note: on a free GitHub plan, Pages requires a public repository. Everything committed is downloadable, which is why CAD sources and original photos are ignored.
