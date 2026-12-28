# Things made by code
One folder per batch: `make.py` (functions, one per thing) and `things.json` (its catalogue entries).

`things.json`: `[{"make":"washing_machine","id":"mk-washing-machine","zh":"滚筒洗衣机","en":"Washing machine","category":"appliance",
"rooms":"bathroom kitchen","mount":"floor","front":0.7,"power":1,"tops":1,"seats":1,"y":1.4,"lamp":{"k":[0.5,0.9,0.5],"lm":600}}]`
- categories: seating table bed storage lighting av computer kitchen bath appliance tableware rug decor books plant toy outdoor pet
- rooms: living study bedroom kitchen bathroom dining hall outdoor play (several, by spaces)
- mount: floor wall ceiling surface rug. `front` = free floor wanted before it (m). `tops:1` = things can stand on it. `y` = usual height of a wall thing's bottom edge. `power:1` = switches on and off. `lamp.k` = where the light is, as fractions of the box (x, up, front); `lm` = lumens.

`make.py`: a function builds the thing in the open, empty Blender scene with `bpy`: real size in metres, Z up, **front towards -Y**, standing on z=0
(wall things: back on the plane y=max, ceiling things hang from their top; build.py moves the origin). No cameras, no lights.
- Blender 5.2 to 5.4, no add-ons. Principled BSDF only, plain values or image textures with UVs in the layer `UVMap` (procedural nodes do not survive the export). Pictures you need: paint them with numpy into `bpy.data.images.new(...)` and `pack()`, or use the CC0 scans in `web/public/finishes/*.webp`.
- What shines when it is on (lamp shades, screens, displays, indicator lights) gets its own material with Emission; its name starts with `glow`, a picture on a screen `screen`.
- Material names say what it is: `steel brushed`, `oak`, `linen sage`.
- Try it: `DH_DEVICE=CPU python3 assets/try.py <id>[,<id>]` makes `web/public/items/<id>.glb`, `web/public/thumbs/<id>.webp`, measurements in `.work/meta/<id>.json`. Look at the picture.
