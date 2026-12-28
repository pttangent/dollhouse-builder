# Build a home with someone

You are the builder. You know the person; this repository knows walls, sizes and furniture. You decide who lives there, which rooms they need
and what belongs where. The tools work out centimetres and tell you what does not fit. Nothing here guesses from a sentence for you.

Read [the people guide](handbook/README.md) for how to work together. Keep the person's words. Ask only what would change the plan.
Python 3 needs no packages. Design, checks and pictures use the same JavaScript as the page, via Node 22+.
Take the whole repository: a partial checkout needs `dh.py server/ web/ examples/ handbook/`.

```sh
python3 dh.py houses                       # ten show houses in different building types
python3 dh.py houses pocket-court          # copies one: house.json, and house.draft.json, which is what an agent wrote
# change the draft for this person
python3 dh.py build house.draft.json --again
python3 dh.py render                       # look at house.png yourself before you show it
python3 dh.py open house.json              # the link for the person
```

## Write a draft

A draft says where things belong. `build` finds wall thickness, corners, table heights, door swings and free spots.

```json
{"name":"A court for two","trim":"trim-oak",
 "levels":[{"id":"g","y":0,"height":2.6},{"id":"u","y":2.76,"height":2.5}],
 "rooms":[
  {"id":"living","use":"living","level":"g","box":[0,0,8.6,5],"floor":"oak-herringbone","wall":"plaster-white"},
  {"id":"court","use":"outdoor","level":"g","box":[0,5,8.6,9],"open":true,"enclosed":true,"floor":"gravel-dark"},
  {"id":"loft","use":"bedroom","level":"u","box":[4.8,0,8.6,5],"floor":"wood-planks","wall":"wallpaper-clouds"},
  {"id":"height","void":true,"level":"u","box":[0,0,4.8,5],"wall":"plaster-white","beams":{"count":2,"along":"z"}}],
 "stairs":[{"from":"g","to":"u","end":[4.8,0.6],"yaw":90,"width":0.9,"under":"books","finish":"trim-oak"}],
 "openings":[
  {"between":["living","court"],"kind":"sliding","along":3.4,"width":4,"height":2.4,"grid":[1,2],"open":0.8},
  {"room":"living","wall":"west","kind":"window","along":3,"width":1.6,"sill":0.6,"tall":4,"grid":[2,5]},
  {"room":"living","wall":"east","kind":"door","along":4.2}],
 "items":[
  {"asset":"mk-loveseat","id":"sofa","room":"living","against":"west","along":3},
  {"set":"kitchen-nordic","room":"living","against":"north","along":6.7,"without":["decoration","upper","hood"]},
  {"asset":"mk-maple","room":"court","at":[1.6,7.2]},
  {"asset":"mk-double-bed","id":"bed","room":"loft","against":"east","along":2.4},
  {"asset":"mk-nightstand","id":"stand","room":"loft","against":"east","along":0.9},
  {"asset":"mk-portable-lamp","on":"stand"}],
 "outside":{"ground":"fs-lawn","wall":"plaster-white"},"roof":{"kind":"flat","finish":"paint-ink"}}
```

- One set of coordinates: metres, x to the east, z to the south. `box` is [west, north, east, south]. `along` is the x (north and south walls)
  or z (east and west walls) of the middle, or `left`, `middle`, `right`. `at` is [x, z]. Yaw 0 faces south, 90 east.
- Things: `against` a wall; `on` a named thing with `u`,`v` from 0 to 1; `beside` or `facing` a named thing; or just `at`. Name (`id`) what others refer to.
  `set` places a group from `web/public/sets.json`; `without` and `swap` change it.
- Height: `void` is a room without a floor over a lower one, `tall` carries a window up through it, a stair `end`s at the edge of the upper floor.
- Outdoors: `open` rooms are gardens, decks and pools. `rail:false` leaves the edge free, `enclosed:true` (or a height such as 1.8) puts walls around a court.
  Round the house: `"room":"outside"` with `at`. Trees `fs-longan`, `fs-camphor`, `fs-cedar`, `fs-coconut`, bushes `fs-round-bush`, `fs-hydrangea`; `fs-court-tree` is small enough
  for a court. Plant behind and to the west: the page looks in from the south-east.
- Buildings: `columns`, `beams`, `grid` panes, `panel:{height,finish}` for a half-solid glass partition, `under:"books"` or `"cupboards"` below a stair,
  `roof.parts:[{box,along,kind,pitch,level}]` for one ridge per wing.

`build` answers with three lists. *moved*: what it shifted and why. *no room*: what it could not place; give it another wall or something smaller.
*error* and *advice*: errors must go; advice such as "Snug: 45 cm fits, 60 is easier" is for you and the person to weigh. An old small flat may keep it.
Correct the draft, build again with `--again`. For a plan somebody else wrote by hand, `python3 dh.py mend house.json` repairs small slips.

## With the person

Show house.png and the printed link. The link works on that computer. For a remote person give house.json and let them drop it on their page.
When they have moved things run `python3 dh.py read house.json --json` and work on that plan from then on, with `add` and small edits: a new `build` refuses to
overwrite what a person placed. Keep the adjacent .house.json.live file and every object marked `"by":"human"`. Ask before moving or removing one.
Reopen the revised file with open. If the house changed meanwhile, read it again and reconcile first.
Use `python3 dh.py answer "How do I move a chair?" --json` for answers, pictures and what to offer next.
Over MCP the same steps are show_houses, build_house, look_at_house, mend_house, edit_house. See [connection instructions](web/connect.txt).

## Without a shell

Write a plan named house.json, or on the page run `await house.build(draft)`. A plan has exact positions; this one you can drop on the page.

```json
{"version":1,"name":"Reading room",
 "rooms":[{"id":"den","use":"living","poly":[[0,0],[5,0],[5,4],[0,4]]}],
 "openings":[{"id":"entry","kind":"door","room":"den","edge":2,"at":1},
             {"id":"sun","kind":"window","room":"den","edge":0,"at":2.5,"width":2}],
 "items":[{"id":"seat","asset":"ph-sofa-02","room":"den","at":[2,0,1],"yaw":0}]}
```

Read [the short catalogue](web/catalogue-short.txt) and [the plan guide](web/llms.txt).
For a portable link append `#p=` plus unpadded base64url of the UTF-8 plan to the builder page address.
Gzip before encoding is optional. Use the file when the finished URL exceeds 8,000 characters.
Have the person send back the edited file or link. Compare it with the original before making more changes.
Include asset credits. Items starting dc-, dh- and fs- are CC BY-NC. For commercial work choose only CC0.

## Changing the builder

Read SPEC.md and README.md. Keep web/core pure, without DOM or three.js. Keep checks and geometry there.
No bundler or CDN. Python standard library outside the browser. Generate web/public from assets/, the show houses from examples/houses/ with `node examples/node/houses.mjs`.
Run one local Blender at a time with `python3 assets/try.py <id>`. Never print or store the GPU token.
Use `npm test`, `python3 -B -m unittest discover -s tests/server` and `python3 -B -m unittest discover -s tests/connect`.
