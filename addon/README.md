# RelightableLightMap

A static diffuse light map and a small irradiance grid for Three.js r187 and
`WebGLRenderer`. Prepare once, then change the direction or colour of the sun,
the sky gradient and the levels or colours of fixed point lights. The module
worker sleeps between requests. There is no render loop.

This is a standalone adaptation of the builder's stackless ray traversal, sparse
cosine-weighted transfer, directional sky bins, fixed point visibility,
five diffuse bounces and first-order probe gather. Clipping triangles to
the UV atlas replaces rectangular surface grids. Sun visibility uses a
shadow ray per lit patch. The static version omits incremental geometry
updates, display adaptation and specialised near-source quadrature.

## Try it

Use the local Three.js r187 installation. From the directory containing
`addon/`, serve the parent directory on loopback.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory ..
```

From the [local listing](http://127.0.0.1:8000/), open this project and then
[addon/example.html](./example.html).
Tap Morning, Noon, Dusk or Night, then switch the lamp on or off.
The example maps `three` and `three/addons/` to the complete local package.
For another project copy `RelightableLightMap.js`, `worker.js`, `geometry.js`
and `transport.js` together and point the import map at that project's Three.js.
Allow same-origin module workers. No bundler or CDN is involved.

## Use

```js
import { Color, Vector3 } from 'three'
import { RelightableLightMap } from './addon/RelightableLightMap.js'

// group contains static Mesh objects. sun and point stay in the rendered scene.
const map = new RelightableLightMap(64, { resolution: [5, 3, 4] })
await map.prepare(group, [point])
const sky = { strength: 1, horizon: new Color(0xfff7ee), zenith: new Color(0x97c4ff) }
await map.update({ sun, sky })

const materials = new Set()
group.traverseVisible(mesh => {
  if (mesh.isMesh) for (const m of [mesh.material].flat()) materials.add(m)
})
for (const m of materials) {
  m.lightMap = map.texture
  m.needsUpdate = true
}
renderer.render(scene, camera)

// Run only when the lighting changes.
sun.position.set(-3, 2, 4)
point.intensity = 5
sky.strength = 0.38
await map.update({ sun, sky })
renderer.render(scene, camera)

const irradiance = map.probes.getIrradianceAt(new Vector3(0, 1, 0), new Vector3(0, 1, 0))

// When retiring the map, detach it before disposing it.
for (const m of materials) {
  m.lightMap = null
  m.needsUpdate = true
}
map.dispose()
```

- `prepare(root, points, bounds)` calls `unwrapUVs` on world-space proxies.
  On success the visible meshes receive new geometries with `uv1`. The original
  geometries remain available and are restored on disposal. Use separate
  materials for meshes outside the atlas. An optional `Box3` sets the probe volume.
- `update({sun, sky})` reads a `DirectionalLight` and its target, plus the
  registered `PointLight` objects. Use decay 2 and unlimited range. Omit the
  sun or sky to switch it off. Set a point's intensity to zero to switch it off.
  Sky strength scales the linear RGB gradient, in units of radiance times π.
  The lower hemisphere is dark.
- The texture is linear RGBA16F, bilinear, channel 1, without mipmaps.
  It holds sky and reflected irradiance. Keep direct lights and their shadows
  live. Adding the same sky as ambient diffuse light would count it twice.
- The grid is for objects without the map. Each cell stores 12 floats in
  `probes.sh`, RGB constant followed by RGB X, Y and Z, X index fastest.
  Sample with a world position and unit world normal. Interpolation clamps at
  the grid edge and may cross thin occluders. Probes inside solids can be dark.
- Geometry, visibility, diffuse albedo, point positions and probe bounds are
  fixed. Dispose and prepare a new mapper after changing them. A moved point
  is rejected. Use opaque, front-facing triangle meshes or `BoxGeometry`
  proxies. The solver uses flat geometric normals and material colours.
  Textures, emissions, transparency, skinning, morphs, instancing and specular
  transport are outside its scope. Use metre-scale coordinates near the origin.
- The default is 64², 96 cosine rays per covered texel, 64 rays per probe and
  a 4 × 3 × 4 grid. One clipped texel footprint supplies a patch centre.
  Small bright features and sharp indirect shadows can be missed. Inspect
  `map.stats.warnings` for tiny or excluded faces. Increasing the side length
  squares the possible patch count. Prefer simple meshes on phones.
- Unwrapping, world transforms and half-float packing run on the caller.
  A module worker measures visibility and solves the lighting. With
  `worker: false` or no Worker API the same code runs on the caller.
  `map.stats.prepareMs` and `relightMs` measure solver work only.

## Comparison

The local r187 examples were checked first. `LightMapper` uses WebGPU and
requires a reset when lighting changes. `LightProbeGridWebGL.bake()`
recaptures cube faces. Neither example reuses static diffuse transport across
lighting changes. There was no offline snapshot of open Three.js issues or
pull requests. Network access was excluded, so duplication upstream is still
unverified. No issue or pull request was opened.

The test uses the same seven meshes, direct lights and four hours as the
example. The 64² atlas produced 2,246 patches and 84,294 sparse links. Preparation
took 63.3 ms in Node 22.22.0, including unwrapping. For each hour the benchmark
warms up five times, then times 30 updates including half-float packing.
These are desktop CPU results without worker messaging, rendering or upload.

| Hour | Map median | Map p95 | Map RGB error | CPU grid reference RGB error |
| --- | ---: | ---: | ---: | ---: |
| 07 | 1.36 ms | 1.64 ms | 1.57% | 9.23% |
| 12 | 1.37 ms | 1.41 ms | 1.13% | 7.38% |
| 18 | 1.35 ms | 1.39 ms | 2.59% | 12.31% |
| 22 | 1.11 ms | 1.11 ms | 3.58% | 10.90% |

Error is the sum of absolute RGB differences divided by the sum of reference RGB
across 17 fixed surface points, excluding primary direct lighting. The independent
path tracer uses the original triangles, up to 12 hits and 4,096 paths per point.
The map is read through bilinear interpolation of the actual half floats.
The CPU grid reference uses r187 `getProbePosition`, 8² rays per cube face,
`SphericalHarmonics3` projection, five passes and the same half-cell normal bias.
It uses ray intersections for visibility. Rasterization, shadow maps, GPU
precision and actual grid timings require the browser check below.

| Method on WebGL2 | Work per lighting change | Retained storage for this fixture | Measured browser time / error |
| --- | --- | --- | --- |
| RelightableLightMap | One worker solve and texture upload | 1,117,180 B CPU transfer, 2,880 B CPU probes, 32,768 B each for CPU and GPU map | 1.7–2.7 ms / 1.1–3.6% |
| r187 LightProbeGridWebGL | 60 probes × 6 faces × 5 passes = 1,800 scene renders plus projection and packing | 31,880 B GPU colour targets | 97–109 ms / 7.5–11.4% |
| pmndrs/gi | WebGPU required, no WebGL2 path in the local survey | Unavailable | Unavailable |

Storage counts typed arrays and nominal colour payloads. It excludes geometry,
JS object overhead, temporary messages, depth buffers, common direct shadows
and driver allocation. The r187 grid uses two 5 × 3 × 42 RGBA32F atlases,
a 9 × 60 RGBA32F batch, one 8² RGBA16F cube and a black fallback texel.
The map trades additional CPU memory for reusable transport. Both static
methods can stay idle. By its own description pmndrs/gi traces probes every frame and
has no WebGL fallback. The package was
unavailable here. No WebGPU performance or quality comparison is claimed.

## Reproduce

Run from the directory containing `addon/`.

```sh
node --test addon/test/*.test.mjs
node addon/test/bench.mjs
node addon/test/browser.mjs
```

The last command uses installed Playwright and Chrome, routes all requests
to local files, disables WebGPU and requests 4× CPU throttling. It exercises
touch at 390 × 844, reduced motion, rotation, the idle draw count and the
4 s preparation and 100 ms relight worker budgets. It saves `addon/phone.png`
or a path supplied as the first argument. It checks the map against GPU
readback and prints the actual per-hour WebGL2 comparison after one warm-up.
The map timing includes worker messaging, packing and upload. Grid timing
includes all five passes. Both finish GPU work before the timer stops.
The r187 comparison requires renderable and filterable float textures.
The browser figures above come from one Apple laptop GPU in headless Chrome with
4× CPU throttling, one sample per hour. Real phones have not been measured.
