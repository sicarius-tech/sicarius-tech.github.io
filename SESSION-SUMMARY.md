# Sicarius: session summary

**Session:** 27 Nov 2026 · **Status at time of writing:** first draft of the website built and committed (`b81aa46 save`), and a business analysis done.

> Private notes: this file contains costs and partner strategy and is excluded from git via `.gitignore`.

---

## 1. Context

- **Sicarius** (sicarius.ch) is a **side project** testing whether cheap, attritable unattended ground sensors can be built.
  - **Lurker:** seismic sensor.
  - **Tripwire:** passive infrared (PIR) sensor.
  - **Spider Mesh:** a proprietary smart mesh linking them. No frequency is stated publicly.
- **Facts you provided:**
  - Materials cost about **CHF 140** per sensor; about **CHF 500** per unit is a realistic price.
  - Ranges depend heavily on conditions: seismic **up to 100 m radius**, PIR **up to 200 m**.
  - Prototypes are built in Switzerland. No export classification or certification yet.
  - Volume production would have to be done by a large company.
- **Working rule:** don't invent specs or copy. Ask, or use a visible placeholder.

## 2. Website: what was built

### Decisions you made
| Topic | Decision |
|---|---|
| Structure | One long page. **No scroll-snap** (dropped as awkward with header, hero and footer) |
| Inspiration | anduril.com / palantir.com, with Anduril-style tiled image mosaic |
| Look | Dark monochrome plus one accent colour (`--accent` in `assets/css/site.css`, currently orange `#ff6a1f`) |
| Products | Each has an **interactive drag-to-rotate 3D viewer** from the CAD models |
| Hero image | `img/img1.JPG` (Marines on a dune) approved, *but see the open item on photo rights* |
| Specs | Labelled placeholders ("—") until real numbers are confirmed |
| Mesh naming | "Spider Mesh", no frequency |
| Contact | Placeholder `contact@sicarius.ch` |

### Page sections (`index.html`)
1. Hero (photo, headline, CTAs)
2. Systems: tiles for Lurker / Tripwire / Spider Mesh / Attritable by design (image placeholders)
3. Attritable by design: statement + 3 principles
4. Lurker: copy, spec grid, 3D viewer (Wire/Reset buttons), image strip
5. Tripwire: same, mirrored
6. Spider Mesh: interactive 3D scene rebuilt from the `mesh.html` prototype:
   - Terrain, road and treeline.
   - The real Lurker and Tripwire models, drawn oversized so they're visible.
   - Seismic pulse rings, and PIR detection fans in place of the prototype's laser walls.
   - Range-based mesh links.
   - A person and a vehicle moving through; detections hop across the mesh and the status line reports the hop count.
7. Contact + footer

### Files
```
index.html               page
assets/css/site.css      styles
assets/js/site.js        header, mobile nav, scroll reveals, ?draft markers
assets/js/viewer.js      product 3D viewers (three.js r160, GLTFLoader + meshopt)
assets/js/mesh-scene.js  Spider Mesh scene
assets/models/*.glb      optimized models (committed)
assets/img/hero*.jpg     web-sized, metadata-stripped photo (committed)
tools/build-models.mjs   OBJ → GLB build
package.json             `npm run models`, `npm run serve`
README.md                preview, model updates, deploy instructions
```
- **`?draft`** in the URL outlines all placeholder copy that still needs replacing.
- Checked with headless-Chrome screenshots at 1440 px and 390 px (mobile).
- **Touch devices:** tap a viewer to start rotating it; tap outside to go back to scrolling.

### 3D model pipeline
| Model | Source | Output |
|---|---|---|
| Lurker | `obj/Seismic.obj`, 1.4 MB, Z-up | `lurker.glb` **58 KB**, full detail (13k tris) |
| Tripwire | `obj/PIR-Sensor-smol.obj`, **102 MB** | `tripwire.glb` **438 KB** (1.0M → 133k tris) |

- **Steps:** obj2gltf → strip normals and UVs → weld → simplify → rotate to Y-up → meshopt compression. Settings for each model are in the `MODELS` table in `tools/build-models.mjs`.
- **To rebuild:** `npm install` once, then `npm run models` (or `npm run models -- tripwire` for one model).

### GitHub Pages
- The site is fully static and works on Pages as-is.
- **Raw OBJs cannot go on GitHub:** the PIR file exceeds the 100 MB limit, and Pages doesn't serve Git LFS files. A free plan also requires a public repo, which would expose the CAD.
- **Solution:** OBJs stay local in the ignored `/obj/` folder; only the GLBs are committed.
- **`.gitignore` covers:** `/obj/`, CAD file types, `/img/` (camera originals), `node_modules/`. The folders are anchored to the root so `assets/img/` is still published.
- **Remote:** `git@github.com:sicarius-tech/sicarius.ch.git`. Enable under Settings → Pages → `main` / root.

## 3. Business analysis

### Market
- **Size:** published reports put ground sensors at about **$0.5B**, or **$2.2–2.6B** under broader definitions, growing about 5% a year. These reports cover the traditional market of expensive systems; cheap attritable sensors are a newer category they barely capture.
- **Price reference:** Ukraine's **Sky Fortress** network runs on 10–14k acoustic sensors at **$400–500** each. This sets what buyers expect "attritable" to cost, and Sicarius's CHF 500 matches it.
- **Main incumbent:** **Bertin Exensor (Flexnet)**, a mesh-networked ground sensor family on long frame contracts:
  - Netherlands: €45M over 9 years (2025).
  - Four Nordic countries: 10 years.
  - Germany: repeat Bundeswehr orders.
  - Poland: about €15M for 116 systems, roughly €130k per system including support.

### Unit economics (rough estimates)
- **Cost per km of barrier**, if the ranges hold in practice:

  | | Sensors per km | Cost per km |
  |---|---|---|
  | PIR | about 5–7 | **CHF 2.5–3.5k** |
  | Seismic | about 6–10 | **CHF 3–5k** |

  This is the strongest sales argument.
- **Not in the CHF 140:** assembly and testing, possibly the battery, packaging, warranty, and certification (radio approval, electromagnetic compatibility, environmental and waterproofing tests; roughly five figures in CHF per product).

### Customer groups
| Group | Opportunity | Obstacle |
|---|---|---|
| Swiss Armed Forces | Credibility at home | No ground-sensor tender found; small volumes |
| European / NATO | Largest budgets | Swiss origin. The EU's SAFE defence loans fund only suppliers based in the EU, the EEA states or Ukraine, so Swiss firms are probably excluded (unconfirmed reading). Buyers worry about Swiss re-export rules |
| Ukraine | Largest real demand | Direct war-material exports banned; very cheap local competitors |
| Civil security | Easiest exports | Buyers want reliability and integration, not attritability |

### What decides most of this
1. **How SECO classifies the sensors:** war material, specifically military goods, or dual-use goods. This decides whether Ukraine is possible and how hard all other exports are.
2. **Swiss export law:**
   - A **referendum on 29 Nov 2026** decided whether to drop the no-re-export requirement for 36 partner countries. **Check the result.**
   - One law firm reports the Ukraine-specific restrictions were repealed on 1 Sep 2026. Not confirmed against an official source.
3. **An EU entity or production site** could open up SAFE and the European Defence Fund. Discuss with a lawyer.

### Recommended route: license the design
- **Model:** a partner handles classification, certification, production and sales. You supply the proven design and performance data.
- **Illustrative earnings:** a 3–8% royalty is about CHF 15–40 per unit, so **CHF 15–40k per 1,000 sensors** and CHF 150–400k per 10,000.
- **What makes the design licensable:**
  - **Measured data:** detection probability against distance for a person and a vehicle, false-alarm rate, battery life, range per mesh hop.
  - **A legal radio band:** 915 MHz is a US band. In Switzerland and the EU the usual option is 868 MHz, with limits on how often a device may transmit. That matters for a relaying mesh.
  - **Clean ownership:** check your employment contract.
  - **Manufacturing documentation:** bill of materials, assembly drawings, test procedure.

### Potential Swiss partners (none found selling ground sensors yet)
| Priority | Company | Fit |
|---|---|---|
| 1 | **Securiton AG** (Zollikofen) | Sells SecuriWall M3 mobile camp protection to armed forces; already an armasuisse supplier. Your sensors as a cheap outer ring |
| 2 | **RUAG MRO** (Bern) | State-owned; "Sensors, Communication & Ground" business area. Already produces under licence (Patriot mast system) |
| 3 | **Safran Vectronix** (Heerbrugg) | Soldier observation devices feeding digital networks (MOSKITO). Your sensors could tell observers where to look. Owned by Safran (France) |
| – | Thales Suisse, Destinus, GDELS-Mowag | Weaker fit |
| ✗ | **Rheinmetall Air Defence** (Zurich) | Its group sells **ASN100**, a low-cost sensor network: a competitor |

- **Other routes in:**
  - armasuisse Science and Technology: reconnaissance research programme, field trials.
  - Innosuisse–armasuisse dual-use call: CHF 20M; 2026 deadline passed, watch for 2027.
  - SWISS ASD and Swissmem: industry associations and their events.
- **Contacts found (verify before use):**
  - Securiton: +41 58 910 50 50, Alpenstrasse 20, 3052 Zollikofen.
  - RUAG: innovation unit "RIO" / Innovation Accelerator Programme, via ruag.ch.
  - Safran Vectronix: Max-Schmidheiny-Strasse 202, 9435 Heerbrugg.
- **Approach:**
  1. Check your employment contract.
  2. Fix the website.
  3. Prepare a one-page summary.
  4. Send a short first email (a German draft is in the session).
  5. Share technical details only after an NDA.
  6. Start with Securiton; follow up once after about 2 weeks.

## 4. Open items

**Website**
- [ ] **Replace the hero photo.** It looks like an official US military (DVIDS) image, and on a startup homepage it implies endorsement. Shoot your own field photos.
- [ ] **`mesh.html` is committed** and says "915MHz". Remove it or add it to `.gitignore` if you don't want the band public.
- [ ] Add the confirmed ranges ("up to …", with target type and conditions), the "under CHF 500" figure, and cost per km.
- [ ] Add a "Partner with us / licensing & evaluation" contact; confirm the email address.
- [ ] Replace placeholder copy (see `?draft`), image placeholders and model numbers.
- [ ] Consider German and French versions for Swiss buyers.

**Questions still unanswered**
- [ ] Which side of the Tripwire is the lens, and how is it deployed (ground, stake, tree)?
- [ ] Should the sensors in the mesh scene be shown at realistic size?
- [ ] Does Spider Mesh have a base station that receives alerts? If so, the scene should show alerts travelling to it rather than spreading everywhere.
- [ ] Is the Lurker staked into the ground (as the CAD spike suggests)?
- [ ] Is CHF 500 the manufacturer's selling price, and does CHF 140 include battery and enclosure?
- [ ] Does "large company" mean a contract manufacturer that only builds, or a partner that also sells?

**Business**
- [ ] Check the 29 Nov 2026 referendum result.
- [ ] Ask SECO informally how the sensors would be classified.
- [ ] Collect field-test data.
- [ ] Check employer IP rights.
- [ ] Contact Securiton → RUAG → Safran Vectronix.
