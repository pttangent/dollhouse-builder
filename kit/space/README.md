# A house where everyone has their own resident

For a Space with a server. `python3 pull.py space house.json ./home --backend` makes this folder:

- `page/`: the house, as plain files. `index.html` must be served with the files beside it, as modules.
- `server/src/`: `actions.ts` with `getResidents`, `addMyResident`, `updateMyResident`, `getHouse`, `changeHouse`, `setBuilding`; `schema.ts` with one table; `identity.ts`, which says who is asking; `dollhouse/`, the rules.
- `client/src/bridge.ts`: gives the page the space's own typed client. Bundle it with the space's build and load it in `page/index.html` as a module.

## To do in the Space

1. Make a fullstack space. A static one has no actions and no database.
2. Copy `server/src/` in. Make the migration for `schema.ts` the way the space's tools do.
3. **Compare `identity.ts` with the type of `ctx.viewer` in the installed `@hatch/space-sdk`,** and with a space of yours where this already works. It must give: the same text for a person on every device and for that person's own Muse; another text for every other person; nothing for a guest. Change only this file.
4. Bundle `client/src/bridge.ts`, and add its script to `page/index.html`, before `view/main.js`.
5. Serve all of `page/`. The house finds its files beside its scripts.

The page asks `getResidents` every second and a half. It never keeps residents in the browser. Without the server it says that the house cannot be reached.

## What the server refuses

Every answer has `ok`. A refusal is `{ok:false, code, message}` and changes nothing.

| code | when |
|---|---|
| `guest` | somebody who is not signed in, or may only view, writes |
| `one_each` | a second resident for the same person |
| `name_taken` | the name of somebody who lives here |
| `not_yours` | `updateMyResident` with `resident` of somebody else |
| `no_resident` | an update before moving in |

There is no field for the owner of a resident and no action that writes somebody else's. The owner of the Space cannot move anybody else's either.

## Changing the house

At first only the owner may. `setBuilding` (owner only: `owner_only`) gives or takes the right, for one resident or for all; moving in never gives it. `changeHouse` takes a `layout` from `getHouse`, a changed `plan` with the `plan_rev` it was made from as `base`, or `back`. It refuses with `no_building`, `hands` (somebody else is at it), `changed` (get the house again), `asset` (a thing this Space does not carry), `no_floor`. A house that people changed is kept when the Space is deployed again.

The owner is whoever `identity.ts` calls `owner`.

## Status

`auto` finds something by itself. `tv`, `reading`, `work`, `gaming`, `sleep`, `garden`, `play`, `bath`, `eat`, `exercise`, `out` as far as the house has a place for it. `position` takes `{room}`, `{thing}`, `{person}` or `{at:[x,y,z]}`. `use` takes the id of a thing: the resident does what one does with it.
