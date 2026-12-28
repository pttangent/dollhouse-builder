# Doll-house builder: the contract

A website where any agent (or person) builds the house they are asked for: draws rooms, picks real furniture and
electronics from a catalogue, is told what is wrong, looks at it, bakes the light, takes it away as a file.
The first user of this site is **an agent that has never seen it**. It opens the URL, and must be able to finish a
good house without reading our source. People use the same page with a mouse.

Three workers build this at the same time. Each writes only in its own folders. This file is the only thing shared;
if it must change, say so in your final message, do not edit it.

| Part | Owner | Folders |
|---|---|---|
| Core: plan, geometry of the shell, placement, checks; agent API; agent docs | CORE | `web/core/`, `web/agent.js`, `web/llms.txt`, `web/plans/`, `tests/core/` |
| View: the page, rendering, catalogue browser, editing by hand, showing a bake, export | VIEW | `web/index.html`, `web/view/`, `web/style.css`, `tests/view/` |
| Python: server, API, bake pipeline, command line | BAKE | `server/`, `serve.py`, `dh.py`, `tests/server/` |
| Catalogue and its files | the lead | `assets/`, `web/public/`, `README.md`, `AGENTS.md` |

## Ground rules
- No bundler, no npm install. Browser code is plain ES modules with an import map: `three` -> `./vendor/three.module.js`,
  `three/addons/` -> `./vendor/jsm/` (r187, already there; ask the lead for a missing addon, never load from a CDN).
- `web/` must work from any static host, in any sub-path (relative URLs only). Only baking needs the Python server.
- Everything outside the browser is Python 3.10+ standard library (numpy and Pillow allowed in `server/bake/`). One
  exception: `dh.py` may call `node web/core/cli.mjs`, so that geometry and checks exist once, in JavaScript.
- `web/core/` is pure: no DOM, no three.js, no fetch. It runs the same in Node and in the browser.
- Metres. y up. x to the right, z towards the viewer. Yaw in **degrees**, counter-clockwise seen from above; at yaw 0
  the front of a thing faces +z.
- English comments, short, saying why. UI text in Simplified Chinese with an English switch. No tutorials written in the scene.
- Do causes, not patches. Nothing may float, clip or be the wrong size.

## The plan (`plan.json`), version 1
```jsonc
{ "version":1, "name":"...",
  "levels":[{"id":"g","y":0,"height":2.7}],                     // y is the finished floor
  "rooms":[{"id":"living","level":"g","name":"客厅","use":"living",
            "poly":[[0,0],[5,0],[5,4],[0,4]],                  // right angles only; either winding; [x,z]; inside faces of the walls' centre lines
            "floor":"<finish id>","wall":"<finish id>","ceiling":"<finish id>",
            "walls":{"2":"<finish id>"}}],                     // per-edge override, edge i goes from point i to i+1
  "wall":{"outer":0.2,"inner":0.12},                           // thickness, centred on the poly edge; shared edges become one wall
  "openings":[{"id":"d1","kind":"door|window|arch|glass","room":"living","edge":0,"at":1.2,   // metres from the edge's start to the opening's centre
               "width":0.9,"height":2.1,"sill":0,"to":"hall"}],                               // cuts through to whatever is behind
  "stairs":[{"id":"s1","from":"g","to":"u","at":[1,1],"yaw":0,"width":0.9}],                  // foot centre; climbs towards its front; makes its own hole in the floor above
  "items":[{"id":"sofa1","asset":"<catalogue id>","room":"living","at":[2,0,1.5],"yaw":180,
            "on":"floor|wall|ceiling|<item id>","on_state":true,"tint":"#rrggbb"}],            // at = the asset's origin, world metres; on_state: lamp/appliance on or off
  "outside":{"ground":"<finish id>"},
  "points":[{"id":"socket:living:wall","kind":"socket","room":"living","at":[2,0.3,0.1],"by":"human"}],
  "light":{"hour":15.5,"turn":0} }                              // clock time; turn = degrees the sun is turned
```
`rooms` may have `"open":true` for balconies and gardens (floor and railing, no walls or ceiling) and
`"void":true` for a double-height space over the room below. On an open room `"rail":false` leaves the edge free and
`"enclosed":true` (or a height in metres) puts walls around a court; the void over a court is open sky. `"beams":{count,along,finish}` on a room.
Openings: `"grid":[columns,rows]` of panes, `"panel":{height,finish}` for a solid lower part. Stairs: `"finish"`, `"under":"books|cupboards"`.
`columns:[{at:[x,z],level,size,round,finish}]`. `roof.parts:[{box:[west,north,east,south],along:"x|z",kind,pitch,overhang,level}]` gives each wing its own ridge;
rooms on a lower level without a roof part get a flat one. Inside walls that are mostly glass or opening carry `sheer` and stay in the cut-away view.

A **draft** (`web/core/arrange.js`, documented in AGENTS.md) is what an agent writes: rooms as boxes, things by relation. `arrange(draft,{catalogue,sets})` returns
`{plan,notes,unplaced,problems}` or `{error}`; `mend(plan,{catalogue})` returns `{plan,moved,problems}` and never moves `by:"human"` things. The show houses are drafts in
`examples/houses/`, built into `web/plans/` by `node examples/node/houses.mjs`, pictured by `assets/houses.mjs`.

`points` is optional. Omit it or use `[]` to get the suggested service points. Each entry has a unique `id`, a `kind` of `socket`, `switch`, `lamp` or `water`,
a `room` and `at:[east,up,south]` in metres. Reuse a suggested id to move that point, a new id adds one. Keep entries marked `"by":"human"`.

Lamps are ordinary items. `dim` (.05 to 1) and `warm` (2200 to 6500 kelvin) sit on the item. `room()` hangs a fitting ceiling lamp marked `fitted`, which gives way to stairs and to a lamp of one's own; `lights:false` leaves it out.
`light({item|room, on, dim, warm, fit})` changes one lamp or a room of them. `render` on the plan or on one item is how it is drawn: toon (cosy, the usual one: rounded walls in `web/view/soften.js`, `glb_soft` models without sharp edges), real, paint, pencil, clay; `render({item|room, as})`, without either the whole house.

## The catalogue (`web/public/catalogue.json`), made by the lead
```jsonc
{ "version":1,
  "categories":[{"id":"seating","zh":"坐具","en":"Seating"}],
  "items":[{ "id":"ph-sofa-02", "zh":"双人沙发","en":"Two-seat sofa","category":"seating","tags":["sofa","modern"],
    "rooms":["living","study"], "size":[1.57,0.80,0.66],        // w,h,d in metres, real size
    "mount":"floor|wall|ceiling|surface|rug",                   // surface = stands on a top; rug = flat, may lie under things
    "tops":[{"y":0.74,"x":[-0.9,0.9],"z":[-0.4,0.4]}],          // where other things can stand; may be missing
    "seats":2,"clear":{"front":0.6},                            // free floor wanted in front
    "lamp":{"at":[[0,1.4,0]],"color":"#ffd9a8","lumens":450,"glow":["shade"]},  // glow = material names that shine when on
    "power":true,                                               // electrical thing: has an on/off
    "glb":"items/ph-sofa-02.glb","thumb":"thumbs/ph-sofa-02.webp","tris":4101,"kb":320,
    "source":"Poly Haven","licence":"CC0","credit":"Kirill Sannikov","url":"https://..." }] }
```
Every GLB: metres, front to +z. Origin: floor/surface/rug = middle of the footprint, at the bottom; wall = middle of the
back, at the **bottom** edge, back plane z=0; ceiling = middle of the top, top plane y=0, body below. Meshes use Draco or
plain buffers, WebP or JPEG textures. The file is written while you work: read it, never hard-code ids.

`web/public/finishes.json`: `{ "finishes":[{ "id":"oak-herringbone","zh":"","en":"","for":["floor"],"color":"#c89f6d",
"map":"finishes/x.webp","normal":"...","rough":"...","roughness":0.6,"size":[2.0,2.0],"source":"","licence":"" }] }`
(`size` = metres one picture covers; maps may be missing: then plain colour.)

## Core (`web/core/index.js`), exports
- `empty()`, `normalize(plan)` → a complete plan with defaults, ids filled, or throws `{path,message}`.
- `shell(plan, finishes)` → `[{name,kind,finish,room,level,positions,normals,uvs,indices}]` typed arrays. Closed solids with real
  thickness, mitred corners inside and out, real door and window joinery (frames, leaves, mullions, sills, glass as its own
  part `kind:"glass"`), skirting, floor slab, stairs with treads and railing, balcony railing. uvs in metres / finish size.
  `name` is stable, `kind` ∈ wall|floor|ceiling|slab|trim|door|window|glass|stair|rail|ground. Every wall part also carries
  `side:{normal:[x,z],room}` so the view can hide what stands between the eye and the room.
- `resolve(plan,catalogue)` → `{items:[{id,asset,matrix(16, column major),box(world AABB),foot(4 corners)}],lamps:[{item,at,color,lumens,on}]}`.
- `place(plan,catalogue,request)` → `{at,yaw,on}` or a reason. `request` in the words of an interior designer:
  `{asset,room,against:"north|south|east|west|<edge>",along:0..1|"left|middle|right",gap}`, `{asset,on:"desk1",u:0..1,v:0..1}`,
  `{asset,beside:"bed1",side:"left|right|front|behind",gap}`, `{asset,facing:"tv1",distance}`, `{asset,room,centre:true}`,
  `{asset,room,hang:true,height}`. North = -z. It finds the nearest free position that passes the checks. Things against a
  wall have their back to it.
- `check(plan,catalogue)` → `[{code,level:"error|warning",ids,message:{zh,en},fix?:{...a command that would mend it}}]`: overlaps
  (oriented boxes, with sensible tolerance, a chair may go under a table), outside its room, floating or sunk, blocked door or
  door swing, window blocked by something tall, no way through (a body .60 m wide must reach every room, every seat, bed side and
  appliance front), stair headroom, missing essentials for the room's use (warning), wrong mount, unknown ids.
- `describe(plan,catalogue)` → a short text an agent can read to know the house without seeing it, with a small ASCII floor plan per level.

## The agent's way in (`web/agent.js`)
`window.house`, ready when `document.documentElement.dataset.ready==="true"`. Every method returns a promise of plain JSON
and never throws: `{ok:true,...}` or `{ok:false,error,hint}`. Every change returns the new problems, so an agent learns at once.
`help()`, `catalogue({q,category,room,mount,max:[w,h,d],source,licence,limit})`, `finishes({for})`, `get()`, `set(plan)`, `describe()`,
`check()`, `room({...})`, `opening({...})`, `stairs({...})`, `add({asset,...request})`, `move(id,{...})`, `remove(id)`, `finish(roomId,{floor,wall,ceiling})`,
`light({hour,turn})`, `switch(id,on)`, `do([commands])` (many at once, all or nothing), `undo()`, `redo()`,
`look({view:"dollhouse|top|front|<room id>"|{eye,at,fov},level})`, `screenshot({width,height})` → data URL, `save()` → `{url}` (plan packed into `#p=`),
`export("plan"|"glb")`, `bake({quality,target})`, `bakes()`, `bake_status(id)`, `show_bake(id|false)`.
The same commands work as JSON lines typed into `<textarea id="agent-in">`, answered in `<output id="agent-out">`, for agents that can only click and type;
as `#p=<packed plan>` and `?plan=<url>` in the address. `web/llms.txt` teaches it all in under 250 lines, with one complete worked house; `index.html`
links it (`<link rel="help">`) and carries a short `<noscript>`/meta hint so that an agent reading only the HTML finds it.

The page (VIEW) gives `agent.js` an object with: `apply(plan)`, `look(v)`, `screenshot(o)`, `exportGLB()`, `showBake(bake|null)`, `onEdit(cb)`.
`agent.js` exports `start(view,{catalogue,finishes})`. The single source of truth for the current plan and undo history lives in `agent.js`; the mouse UI edits through the same `window.house`.

## Baking
`POST api/bake {plan,shell,quality:"draft|good|final",target:"auto|5090|local"}` → `{id}`. `shell` is core's shell() with arrays as base64 little-endian.
`GET api/bake/<id>` → `{id,state:"queued|sending|baking|packing|done|failed",progress:0..1,note,seconds,result?}`; `GET api/bakes`; `DELETE api/bake/<id>`; `GET api/health` → which targets are ready.
Result folder `web/public/bakes/<id>/`: `bake.json`, `house.glb`, `day.webp`, `lamps0..n.webp`, `preview.webp` (path-traced still).
```jsonc
{ "id":"","plan_hash":"","made":"iso","quality":"","target":"","seconds":0,
  "encode":{"range":16,"power":4},                // light = range * (pixel/255)^power ; linear, irradiance without the surface colour
  "mesh":"house.glb",                             // whole house: shell and items, uv0 = pictures, uv1 = light chart; node names = shell part name or item id
  "day":"day.webp",                               // sky and what the sun throws back; the sun itself stays a realtime shadow
  "lamps":[{"file":"lamps0.webp","items":["lamp1"],"color":[1,.85,.66]}],   // at most 8 groups, by room; each can be switched off and its light is gone from the walls
  "sun":{"dir":[x,y,z],"color":[],"strength":0} }
```
`plan_hash` = sha256 of the canonical JSON of the plan without `name` and `on_state` (core exports `hash(plan)`; Python must agree). An edited plan no longer matches: the view then goes back to live light and says so quietly.
Without a server, `house.bake()` answers with a `bake.zip` download and the one command that bakes it: `python3 dh.py bake bake.zip`.

# Second part: made for agents, and light that lives

Asked for by the owner: any agent (Muse, Claude, ChatGPT, Codex, Gemini, a script) connects by itself and, from what a
**human says they need**, makes the doll house that answers it; and the design thinks about **light through the day, from morning to night**.

## From a need to a house (`web/core/design/`)
The agent listens to the human and fills a brief; the engine turns the brief into a whole, furnished, checked plan; the agent then edits.
```jsonc
{ "who":[{"kind":"adult|child|baby|elder|dog|cat|guest","name":"","height":1.65,"notes":["works from home","wheelchair","tall","plays piano"]}],
  "needs":["two people read side by side by a window","a big kitchen","a quiet desk", "..."],     // the human's own words, kept
  "rooms":[{"use":"kitchen","area":12,"must":["island"],"near":["dining"],"light":"morning"}],   // optional; what is missing is worked out
  "size":70, "floors":1, "plot":[12,9], "outdoor":"balcony|terrace|garden|none",
  "style":"modern|vintage|warm|nordic|japandi|playful|<free words>", "colours":["sage","oak"], "avoid":["black"],
  "routine":[{"who":"","from":7,"to":9,"does":"breakfast","room":"kitchen"}], "licence":"any|CC0",
  "climate":{"lat":35,"month":6}, "seed":1 }
```
- `questions(brief)` → the few questions still worth asking the human (at most 5, most useful first, with sensible defaults, zh and en).
- `design(brief,catalogue,finishes)` → `{plan,why:[{about,because}],unmet:[{need,reason,suggestion}]}`: several candidates are laid out, scored, the best returned (`alternatives:n` for more).
- `score(plan,brief)` → numbers and plain words per need, daylight, evening light, circulation, privacy, storage, furniture fit.
- `revise(plan,brief,"make the bedroom bigger"-like structured request)` → a new plan that keeps ids and everything untouched.

## Three ways to build, one house (comes before everything else here)
1. **By hand.** A person can build a whole house, from an empty plot to the last cup, with the pointer alone: no agent, no commands, no numbers to type. Press and drag moves the thing itself; a selected room shows handles.
2. **With help.** An agent works on the same house at the same time: it suggests, fills a room, fixes a problem, and shows what it would do before it does it. What a person has placed stays unless they say otherwise. The person can stop it, undo it, take over at any moment.
3. **From one sentence.** "兩個人和一隻狗，在家工作，喜歡下午的光" gives a finished house to choose from. The sentence is read by the agent the person already has. The page has an input box, but only as a socket: it passes the words to what is connected (a live agent, a host page, or an endpoint the person enters) and shows what comes back. No model, account or key is built in. `design()` is the tool such an agent uses to get sound layouts quickly.
**The repository is itself a way in.** A person gives any agent the address of this repository and one sentence. The agent reads `AGENTS.md`, needs nothing else, writes a house, and hands over a page where the person drags things about. Two cases: with a shell (clone, `python3 dh.py new "..."`, `python3 dh.py open house.json`), and without one, only able to read files: it writes the plan JSON from `AGENTS.md`, `web/llms.txt` and a short catalogue list, and gives a file to drop on the page or a link that carries the plan. Then the person changes it and gives it back the same way; what they moved stays.
One changes to another at any time. All three use the same commands, the same undo list, the same checks.

## Built like a real interior, usable by anyone
The rules underneath are those of interior fitting; the surface speaks plainly. Nobody has to know a rule to follow it: things snap to right places, and what is wrong is said in everyday words with a number and one button that fixes it.
- **Measures** (m): main passage 1.0 or more, side passage .75, beside a bed .6, before a wardrobe or drawers .9, behind a pulled-out dining chair .75, sofa to low table .35 to .45, between kitchen counters 1.0 to 1.2, sink to hob .6 to .9, toilet .4 from its middle to each side and .6 before it, shower .9 by .9, clear height 2.4 (2.1 at least under beams and lofts), counter height .85 to .90, wall cupboard .55 to .60 above it, table .72 to .76, seat .42 to .46, pendant .7 to .8 above a table, picture middle 1.5, switch 1.2 to 1.3, socket .3 (1.1 to 1.2 at counters, .6 to .7 at bedsides), curtain rail .15 to .2 above the window. Doors: entrance .9 to 1.0, room .8 to .9, bathroom .7 to .8; a leaf opens fully and hits nothing. Recommendations by region differ: they live in one table (`web/core/rules.js`), name their kind (`must` = physically impossible or unsafe, `advice` = uncomfortable) and can be changed there.
- **Two layers.** Simple (default): colours, snapping, plain sentences. Professional (one switch, same house): dimension lines, clear widths, wall names, elevations, quantities.
- **Papers** for a fitter, made from the plan: dimensioned plan, furniture plan, elevation of every wall, floor and wall finishes with areas and 5 to 10 % waste, doors and windows list, points for sockets, switches, lamps and water, shopping list by room. PDF, DXF, CSV. They say that they are a design draft, not a permit or structural drawing; load-bearing walls and pipes can be marked by hand and then do not move.

## Sorting the things
Every thing has one place by **function** and one or more **styles**.
- `room:"outside"`: a thing that stands on the ground beside the house, `at:[x,z]` in drafts and commands (`y` = lowest floor − 0.16 in a plan). Floor things only; no part of the house, a crown stays out of the walls.
- Function, two steps: sit (sofa, armchair, chair, stool, bench) · sleep · eat · work · store · cook · wash · light · watch and listen · machines · soft goods · on the wall · on tables · plants · outdoors · children · animals.
- Style groups: Nordic, Japanese, mid-century, modern, classic, industrial, cottage, playful, hand-painted. A thing that fits anywhere is `basic`.
- **Sets**: things chosen to go together (a bedroom in mid-century: bed, two nightstands, lamp, rug, picture), placed in one move and replaceable as a whole: "the same room in Japanese style" swaps each thing for one of the same function and size.
- The page: function icons first, style as a row of chips over it, then size, licence. Agents: `catalogue({function,style,set})`.

## Garden plants and `foot`
An asset may carry `foot:[w,d]`: what stands on the ground when that is less than the box in `size` (a trunk, the root of a clump). Overlap, doors and walking use `foot`; the picture and `size` keep the whole plant; plants taller than 1.8 m also may not reach into a wall (`crown`). The origin of such a plant is its root. Plants from Formosa Sports are `fs-`; `assets/made/formosa/extract.py` made them.

## Different people, different layouts
There is no template house. The same rooms and size must come out differently for different people, and nobody is given only one answer.
- `options(brief,{count:3})` → `[{id,name,idea,plan,why,scores,gives,costs}]`: layouts that differ **in kind**, not in the place of a chair: what is open and what is closed, where the day is spent, how private zones lie, which room gets the best light, one big room or two small ones. `idea` is one sentence a human understands ("一家人都在一個大房間裡" / "每人都有一扇能關上的門"), `gives` and `costs` say honestly what one wins and loses. A distance measure keeps look-alikes out (adjacency graph, open/closed, zone positions, room shares; mirror images do not count as different).
- **Taste is learned from choices.** `compare(planA,planB)` → the few differences that matter, as a question for the human. `learn(brief,{liked,disliked,because})` → a new brief whose `weights` lean towards what was chosen (openness, light, privacy, storage, room for guests, working corner, walking distance, cosiness…) and the next options follow. The weights can be read and set by hand.
- **Keep this, change that.** `brief.keep` = ids or areas ("the kitchen stays") that no later proposal touches; `mix({a:"living",b:"bedrooms"})` joins parts of two options and repairs the seams, or says why they do not fit.
- **Several people in one house** who want different things: every wish carries `who`. Each person has weights; `design` looks for the plan where the least satisfied person is as well off as possible, then the sum. `score` reports per person. Where two wishes cannot both be met, it is said plainly, with two or three ways out (a zone each, a time each, a room that changes: folding desk, sofa bed, sliding wall), and the humans decide, not the engine.
- **A given place.** `brief.shell` = existing outline, windows, entrance and pipes (a real flat): only the inside is laid out. Without it the outline is free.
- Everything made for one person is theirs: options are houses of their own (`parent`, `option`), so any can be opened, edited and returned to; nothing is overwritten.

## Build mode: as easy as a life-simulation game
Build by hand with the few moves people know from such games, own look and names, no copied art. Every move is also a command, so an agent and a human build the same way.
- **Walls**: drag a line, drag a box = a room; pull a wall and the rooms on both sides follow, with doors, pictures and cupboards on it; draw a line through a room = two rooms; delete the wall between two = one. Commands `wall_move`, `split`, `join`. Half walls, columns, room dividers.
- **Views**: walls up, cut away, down (key); level up and down, the level below stays faintly visible; grid snap 0.5 m, 0.1 m, free; measurements while dragging.
- **Openings**: hover a wall, the ghost of the door or window slides along it, invalid spots show why. Drag to widen; `windows for this wall` fills a wall evenly.
- **Stairs**: choose a place, the stairs find length, hole and railing by themselves. Straight, L, U, spiral, ship's ladder for small lofts. They may **rise from a void to the edge of a mezzanine**: then no hole is cut, only a gap in the edge railing the width of the stairs.
- **Loft in one move**: `loft({room,side:"east",depth:4,use:"bedroom",stairs:"straight|L|spiral|ladder"})` turns a tall room into a ground floor with a mezzanine and a void, sets heights (2.2 to 2.4 m clear under, 2.0 or more above, 1.35 m for a sleeping loft, said plainly), stairs, railing, and tall windows running through both levels. By hand: drag a platform into a tall room.
- `kind:"tall"`: a window through a void and the room below, one frame.
- **Rooms as blocks**: ready furnished rooms (`rooms/*.json`) and any room of a house can be picked up, turned, mirrored, dropped into another house, saved as own block.
- **Paint and floor**: click one wall, shift-click the whole room; pick a finish from what is there (eyedropper) for finishes and things alike.
- **Hand tools**: pick up, copy, turn in 45 and 5 degree steps, free placing with Alt, sledgehammer (delete), undo without end.
- **Try living there**: a figure of a person or a dog walks the daily round (bed, bath, kitchen, desk, sofa) by the walk raster; where it squeezes, the floor shows it. No figures in exports.
Budget and price tags are not part of it.

## Light through the day (`web/core/design/daylight.js`)
`plan.light = {hour, turn, lat:35, month:6, cycle:false, lamps:"auto|manual"}`. `sun(plan,hour)` → `{dir,elevation,azimuth,strength,colour,sky:{zenith,horizon,strength},moon,phase:"night|dawn|morning|noon|afternoon|golden|dusk"}`:
the one truth for view, bake and design. Smooth, no jumps. `daylight(plan,catalogue)` → per room and per hour (0..24): sun patches in m2, daylight level, glare on screens, lamps' level at night; words such as "morning sun on the breakfast table".
`lamps:"auto"`: each lamp has a natural schedule by room use and routine (kitchen at breakfast and dinner, reading lamp in the evening, night light by the bed) → `lampsAt(plan,hour)` with levels 0..1 that fade.

## As little baking as possible
Light adds up. What costs time depends on the shape of the house, not on the hour or on which lamp is lit. So shape and light are kept apart, and **nothing needs baking to live through a day**.
1. **Things**: every catalogue thing carries its own fine occlusion, made once when the catalogue is made (vertex attribute `_AO`, one byte). Nobody computes it again.
2. **The house**: `web/core/light/` measures once, in a worker, what sees what. Shell and simplified things (boxes with a mean colour) are cut into patches of about 0.5 m; cosine rays from each patch give a sparse transfer (patch to patch) and what each patch sees of the sky, by direction. Any hour, any lamp level is then a sum: direct sun on patches, sky by direction, lamps, three or four bounces. Target: transfer under 2 s for a family house, a new hour under 8 ms. A moved chair renews only the patches it touches or shades.
   `prepare(plan,shell,resolved)` → `transfer`; `update(transfer,changed)`; `relight(transfer,{sun,sky,lamps,fill})` → `{patches:Float32Array rgb irradiance,probes:{origin,step,size,sh:Float32Array}}`; `charts(shell)` → light uv per shell vertex and the texture layout, so that the view shows patches smoothly (bilinear, never across a corner or through a wall). Things take their light from the probe grid (first-order spherical harmonics, no leaking through walls).
   `fill` = the faint glow of the unseen ceiling and front wall that keeps an open doll house readable.
3. **What is sharp** is drawn live: the sun's beam, shadows of near lamps, contact shadows.
4. **One optional bake**, for those who want the last bit: a single high-resolution `detail.webp` (how much each point is darker or brighter than its patch, under even light), multiplied into the live light. It serves every hour and every lamp. `bake.json`: `{...,"detail":"detail.webp"}` with range 2, power 1. `day` and `lamps` maps stay readable for old bakes but are no longer made by default; no per-hour bakes.
5. **Photographs** are path-traced stills on demand.
`plan_hash` leaves out `name`, `on_state` and the whole of `light`: a bake stays good for any hour and any sun.

### Borrowed ideas
[Spider Simulator](https://github.com/marginsystems/spider-simulator) (MIT) also keeps the sun live and bakes only what bounces, for one fixed sun. Worth taking, with credit in the file and in `NOTICE`: contact-hardening sun shadows (blocker search, `closeShadow`), analytic darkening under moved things (`blockers`), reflections dimmed by how open a point is, frames blended while nothing moves (`steady.js`), probes as direction + strength + colour + ambient in two RGBA8 volumes. Not worth taking: its bounce belongs to one hour.

## Open source
The builder is released in the open. No private host names, accounts or paths in code or docs. A baker without our GPU machine uses its own Blender (`local`), or any machine through a small documented adapter (`DOLLHOUSE_REMOTE` = a command that takes a job zip and returns a result zip). Everything in the catalogue names its source and licence.

## Agents connect
- **MCP** (Model Context Protocol) server, Python standard library only: `python3 dh.py mcp` over stdio, and `POST /mcp` (streamable HTTP) on the local server. Tools carry clear schemas and return pictures as image content, so that the agent sees what it builds.
- **WebMCP**: when the browser has `navigator.modelContext`, the page registers the same tools (`web/webmcp.js`).
- **Plain**: `window.house`, typed JSON lines, REST (`web/api.txt`), `llms.txt`, `/.well-known/` pointers, `connect.txt` with copy-paste set-up for common agents.
- **One house, many hands**: `GET/POST api/houses`, `api/houses/<id>` with a revision number; `GET api/houses/<id>/events` (server-sent events). A page opened as `/?house=<id>` follows live: the human watches the agent build, and can move a chair meanwhile; conflicting edits are refused with the newer revision, never lost.

## Phones first

It is made for phones and weak machines; a strong computer gets more, never the other way round. Measure on: a mid-range Android phone about four years old, Chrome, 390 x 844, one hand. WebGL2 only: WebGPU may add, nothing may need it.

| | phone, at most |
|---|---|
| frame while turning or dragging | 33 ms, and nothing is drawn while nothing changes |
| triangles in view | 200 000 |
| draw calls | 150 |
| textures on the GPU | 150 MB |
| first look at a furnished example | 3 MB down, 5 s on 4G; walls and floors first, things after |
| light, measuring the house | 4 s in a worker, the page stays usable |
| light, another hour | 100 ms, in the worker |
| longest block of the main thread | 50 ms |

- Three levels, chosen from measured frame time and not from the name of the device: **light** (no contact shade pass, one small sun shadow, still leaves, shorter lawn, simple models), **normal**, **fine**. It starts low and steps up; the person can fix a level. Losing the GPU context or running out of memory steps down and reloads, the house stays.
- Every level shows the same house: same places, same colours, same sun. Light on a phone is bounce light plus one shadow, not less of a room.
- Everything a mouse can do, a thumb can do: no hover, no right click, no key needed. Main tools within reach of the thumb, a dragged thing sits above the finger, handles 44 px, sheets from below, safe areas, both orientations.
- Baking and photos are extras for a computer. A phone never needs them.

## Working with a person

The project is also a training course: an agent learns here how to build a home together with someone who knows nothing technical.
`handbook/` holds it: how to talk (`together.md`), ready answers with pictures (`answers.json`), practice (`practice.md`), and the pictures, drawn by the tool itself (`pictures.mjs`).
Every way in gives the same answers: `answer_person` over MCP, `dh.py answer`, `house.answer()`. A new feature is finished when a person can ask "what is this for?" and get an answer with a picture.
