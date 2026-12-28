# Doll-house builder

[繁體中文](README.md)

![The page on a computer: a two-storey doll house beside the furniture catalogue](docs/page.jpg)

Build a furnished doll house in the browser. Start from a show house, draw your own, or build it together with your AI agent.

```bash
git clone https://github.com/pttangent/dollhouse-builder
```

```bash
cd dollhouse-builder
```

```bash
python3 serve.py --open
```

Your browser opens http://127.0.0.1:5190. It works while that terminal stays open; Ctrl+C ends it, and `--port 5200` helps when the number is taken. There is nothing to install and no build step. It needs Python 3. Checks and pictures on the command line, also need Node 22 or later.

## What it does

- **Drag to build.** Pull furniture from the drawer into a room. It finds the wall, lines up, and turns red where it does not fit. Doors, windows, walls, stairs and whole rooms drag too. One finger is enough on a phone.
- **Ten show houses.** A loft, three courtyards, a Taiwanese farmhouse and townhouse, a Kyoto machiya, a glass pavilion, a barn and a house on stilts. Open one and move anything in it.
- **The agent is the designer.** It decides who lives there, which rooms they need and what belongs where. The tools work out the centimetres and say what is in the way when something does not fit. It never moves what you placed.
- **Checks from interior fitting, in plain words.** Is the aisle wide enough, does the door open, can you stand in front of the toilet. No drawings to read.
- **Live light.** Drag the hour from morning to night and the sun and lamps follow, with no baking. A lamp is an ordinary item: put it down and it shines. Set its brightness and warmth.
- **Soft and round, or another look.** By default no edge is sharp and the light is gentle. Turn the house, or a single thing in it, realistic, watercolour, pencil or clay.
- **Take it with you.** Save as a link, JSON, a GLB model, drawings for a fitter, photos and a list of credits.

| Morning, noon, evening, night | Cosy, realistic, watercolour, pencil | Phone |
|---|---|---|
| ![One house at four hours](handbook/pictures/hours.jpg) | ![One living room in four looks](handbook/pictures/looks.jpg) | <img src="docs/phone.jpg" width="220" alt="The page on a phone"> |

## Let an AI build

The simplest way: give this folder to your AI and say "Read AGENTS.md and build a home for two people and a dog". It starts from the closest show house, makes it yours, looks at the picture and gives you a link. You drag things around from there.

![Ten show houses](docs/houses.jpg)

| Your AI | How to connect |
|---|---|
| Has a shell (Claude Code, Codex...) | Read [AGENTS.md](AGENTS.md), or `python3 dh.py --help` |
| Speaks MCP | `python3 dh.py mcp`, or `http://127.0.0.1:5190/mcp` while the server runs |
| Can use a web page | `await window.house.help()` |
| Can only chat | Give it `AGENTS.md`, `web/llms.txt` and `web/catalogue-short.txt`, ask for a `house.json`, and drop that file on the page |

For Claude Code, in this folder:

```bash
claude mcp add --transport stdio dollhouse -- python3 "$PWD/dh.py" mcp
```

The ask box on the page is only a socket. No AI comes with it: connect your own assistant or model address. See [web/connect.txt](web/connect.txt).

[handbook/](handbook/README.md) trains an AI like a new member of staff: how to talk with someone who has never drawn a plan, when to ask, and to leave alone what a person placed. Common questions, such as "why bake?", come with pictures to compare.

## Living and building

A switch over the picture. Building: place furniture and change the house. Living: only the outer walls at the back stay, the others leave a line on the floor, and you watch the dogs and cats go about their day. Tap a face and the camera follows it, choose below what it does, and the light in the house follows the clock of your computer. No server needed: the residents are kept in your browser.

## Live together

![Two animals reading on a sofa, two more sitting](docs/together.jpg)

Open the house to friends. Everyone picks a dog or a cat, in any colours, and moves in. They read, cook, play, bathe and sleep, and find things to do by themselves; two in one place do it together. Only people you let in can enter. Everyone's own AI may live there for them and answer their messages.

```bash
node together/local.mjs
```

Needs Node 22. How to put it on the web: [together/README.md](together/README.md). For cloud agents such as Muse there is a furniture index, introductions and turning films of the show houses, and a small client in [kit/](kit/README.md).

## Put it online

Copy `web/` to any static host for building, light, looks and export. `serve.py` is needed for editing live with an AI, MCP, handbook answers and baking.

The server listens on your own computer only and has no accounts or login. Do not expose it to the public internet.

## Baking

You do not need it day to day. Use it for a photo with finer light. It needs [Blender](https://www.blender.org). When the layout changes the old photo is dropped and the page returns to live light.

## Assets and licences

The code is [MIT](LICENSE). The furniture is not all under one licence:

| Ids | From | Licence |
|---|---|---|
| `ph-` | [Poly Haven](https://polyhaven.com) | CC0, commercial use allowed |
| `mk-` | made here, by code | CC0, commercial use allowed |
| `dc-` `dh-` `fs-` | Dream Express, the first doll house, plants from Formosa Sports | CC BY-NC 4.0, **non-commercial, credit needed** |
| `web/public/people/` | the eight dogs and cats and their motions | CC BY-NC 4.0, **non-commercial, credit needed** |

One non-commercial thing makes the whole house non-commercial. Tick "CC0 only" in the catalogue to avoid that. Details in [LICENSE-ASSETS.md](LICENSE-ASSETS.md).

## Not confirmed yet

- Phones were tested in Chrome's emulation, not yet on many real ones.
- Advice and checks are a guide. For real building work ask local professionals about structure, wiring, plumbing and rules.

## Changing it

Start with [SPEC.md](SPEC.md). It says how the parts fit together.

| Where | What |
|---|---|
| `web/core/` | plans, placement, checks, generation. Plain JavaScript without a page |
| `web/view/`, `web/ui/` | drawing, light and the editor (three.js) |
| `web/agent.js` | every command of `window.house` |
| `server/`, `dh.py` | server, MCP, baking, command line |
| `assets/` | where the catalogue comes from, [how to add a thing](assets/README.md) |

Using it needs no installation. Only the tests do:

```bash
npm install
```

```bash
npm test
```

```bash
python3 -m unittest discover -s tests/server
```
