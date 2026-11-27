// Build web-ready GLBs from the CAD OBJ exports.
//
//   npm run models            → build every model in MODELS
//   npm run models -- lurker  → build only the named model(s)
//
// Pipeline per model: OBJ → glTF (obj2gltf) → drop normals/UVs → weld → simplify
// → bake orientation (Y-up) → meshopt compression. The site recomputes normals
// at load time (creased), so stripping them here costs nothing visually.
//
// Source OBJs live in obj/ and are NOT committed (see .gitignore).

import { existsSync, statSync } from 'node:fs';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import obj2gltf from 'obj2gltf';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, simplify, prune, meshopt, transformMesh } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

// ---------------------------------------------------------------------------
// One line per model. Add a new sensor here.
//   ratio: target fraction of triangles to keep (1 = keep all)
//   error: max allowed deviation, as a fraction of the model's size
//   up:    which axis is "up" in the CAD export ('y' or 'z')
// ---------------------------------------------------------------------------
const MODELS = [
  { name: 'lurker',   src: 'obj/Seismic.obj',          out: 'assets/models/lurker.glb',   up: 'z', ratio: 1,    error: 0.0001 },
  { name: 'tripwire', src: 'obj/PIR-Sensor-smol.obj',  out: 'assets/models/tripwire.glb', up: 'y', ratio: 0.12, error: 0.0005 },
];

// Column-major 4×4: rotate −90° about X, turning Z-up into Y-up.
const Z_UP_TO_Y_UP = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1];

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

async function build(model, io) {
  if (!existsSync(model.src)) {
    console.warn(`skip  ${model.name}: ${model.src} not found`);
    return;
  }
  const t0 = performance.now();
  const glb = await obj2gltf(model.src, { binary: true });
  const doc = await io.readBinary(new Uint8Array(glb));

  const countTris = () => doc.getRoot().listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
  const before = countTris();

  // Normals/UVs make every vertex unique and block welding + simplification.
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives())
      for (const sem of prim.listSemantics()) if (sem !== 'POSITION') prim.setAttribute(sem, null);

  await doc.transform(
    dedup(),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: model.ratio, error: model.error, lockBorder: false }),
    prune(),
  );

  if (model.up === 'z') for (const mesh of doc.getRoot().listMeshes()) transformMesh(mesh, Z_UP_TO_Y_UP);

  const after = countTris();
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));

  const out = await io.writeBinary(doc);
  await mkdir(dirname(model.out), { recursive: true });
  await writeFile(model.out, out);

  console.log(
    `built ${model.name.padEnd(10)} ${mb(statSync(model.src).size).padStart(8)} → ${kb(out.byteLength).padStart(7)}` +
    `   ${Math.round(before).toLocaleString()} → ${Math.round(after).toLocaleString()} tris` +
    `   ${((performance.now() - t0) / 1000).toFixed(1)}s   ${model.out}`
  );
}

const only = process.argv.slice(2);
const selected = only.length ? MODELS.filter((m) => only.includes(m.name)) : MODELS;
if (only.length && selected.length !== only.length) {
  console.error(`Unknown model. Available: ${MODELS.map((m) => m.name).join(', ')}`);
  process.exit(1);
}

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

for (const model of selected) await build(model, io);
