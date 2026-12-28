# Build a home from one sentence

Read [the people guide](handbook/README.md) for how to work together.
Keep the person's words. Ask only what would change the plan. Show the result and let them move things.
Run from this folder. Python 3 needs no packages. Design, checks and rendering use the same JavaScript as the page, via Node 22+.

```sh
python3 dh.py new "Two people and a dog, working from home with afternoon sun"
python3 dh.py check
python3 dh.py render
python3 dh.py open house.json
```

Show house.png and the printed link. Open starts the local server if needed. The link works on that computer.
For a remote person give house.json and the address of their builder page. Let them drop the file there.
Use `--out another.json` with new for a second home. Existing files are kept.
When they finish moving things, run `python3 dh.py read house.json --json`. Keep the adjacent .house.json.live file.
Read returns the revision and plan and refreshes the file. Use `--out returned.json` to keep both copies.
Keep every object marked `"by":"human"`. Ask before moving, removing or replacing it.
Reopen the revised file with open. If the house changed meanwhile, read it again and reconcile first.
Use `python3 dh.py answer "How do I move a chair?" --json` for answers, pictures and what to offer next.
To compare three alternatives, use design_house and wait for the person's choice. See [connection instructions](web/connect.txt).

## Without a shell

Write a UTF-8 file named house.json. Here is a complete small home you can check or drop on the page.

```json
{"version":1,"name":"Reading room",
 "rooms":[{"id":"den","use":"living","poly":[[0,0],[5,0],[5,4],[0,4]]}],
 "openings":[{"id":"entry","kind":"door","room":"den","edge":2,"at":1},
             {"id":"sun","kind":"window","room":"den","edge":0,"at":2.5,"width":2}],
 "items":[{"id":"seat","asset":"ph-sofa-02","room":"den","at":[2,0,1],"yaw":0}]}
```

Read [the short catalogue](web/catalogue-short.txt) and [the plan guide](web/llms.txt).
Use metres. Room corners are [east,south], placements [east,up,south]. Yaw 0 faces south, 90 east.
For a portable link append `#p=` plus unpadded base64url of the UTF-8 plan to the builder page address.
Gzip before encoding is optional. Use the file when the finished URL exceeds 8,000 characters.
An agent with page access can run `await house.set(plan)`, `await house.check()` and `await house.save()`.
Have the person send back the edited file or link. Compare it with the original before making more changes.
Include asset credits. Items starting dc-, dh- and fs- are CC BY-NC. For commercial work choose only CC0.

## Changing the builder

Read SPEC.md and README.md. Keep web/core pure, without DOM or three.js. Keep checks and geometry there.
No bundler or CDN. Python standard library outside the browser. Generate web/public from assets/.
Run one local Blender at a time with `python3 assets/try.py <id>`. Never print or store the GPU token.
Use `node --test tests/core/*.test.mjs tests/view/*.test.mjs tests/connect/*.test.mjs`,
`python3 -B -m unittest discover -s tests/server` and `python3 -B -m unittest discover -s tests/connect`.
