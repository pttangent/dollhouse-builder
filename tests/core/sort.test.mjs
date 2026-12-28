import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = file => JSON.parse(readFileSync(new URL('../../' + file, import.meta.url)))
const source = read('assets/classify.json')
const { items } = read('web/public/catalogue.json')
const catalog = new Map(items.map(item => [item.id, item]))
const { styles, sets, fit, swap } = read('web/public/sets.json')
const main = 'sit sleep eat work store cook wash light av machines soft wall tabletop plants outdoors children animals'.split(' ')
const eps = .0001

test('each published item has exactly its reviewed function and styles', () => {
  assert.equal(catalog.size, items.length)
  assert.ok(items.length >= 472)
  assert.deepEqual(new Set(Object.keys(source)), new Set(catalog.keys()))
  assert.deepEqual(new Set(items.map(o => o.function[0])), new Set(main))
  assert.deepEqual(styles, 'nordic japanese mid-century modern classic industrial cottage playful hand-painted'.split(' '))
  for (const item of items) {
    const { id, function: fn, styles: tags } = item
    assert.deepEqual({ function: fn, styles: tags }, source[id], id)
    assert.equal(fn.length, 2)
    assert.match(fn[1], /^[a-z]+(-[a-z]+)*$/)
    assert.ok(tags.length && new Set(tags).size === tags.length, id)
    assert.ok(tags.every(s => styles.includes(s) || (s === 'basic' && tags.length === 1)), id)
  }
})

test('main rooms have at least three different styles and named sets', () => {
  assert.ok(sets.length >= 24)
  assert.equal(new Set(sets.map(s => s.id)).size, sets.length)
  for (const room of ['living', 'dining', 'kitchen', 'study', 'bathroom', 'bedroom', 'entry', 'kids',
                      'nursery', 'laundry', 'balcony', 'garden']) {
    assert.ok(new Set(sets.filter(s => s.room === room).map(s => s.style)).size >= 3, room)
  }
  for (const s of sets) {
    assert.ok(s.zh && s.en && styles.includes(s.style) && s.items.length >= 3, s.id)
    for (const p of s.items) {
      const tags = catalog.get(p.asset).styles
      assert.ok(tags.includes(s.style) || tags.includes('basic'), s.id+' / '+p.asset)
    }
  }
})

function box({ at: [x, y, z], size, yaw, on }) {
  let [w, h, d] = size
  if (yaw % 180) [w, d] = [d, w]
  const back = on === 'wall' ? z : z - d/2
  return [[x-w/2, x+w/2], [y, y+h], [back, back+d]]
}

test('relative placements fit the declared size, stand on their supports and do not intersect', () => {
  for (const s of sets) {
    const placed = new Map()
    for (const p of s.items) {
      const what = s.id + '/' + p.id
      assert.ok(p.id && p.role && !placed.has(p.id) && !['wall','floor','ceiling','rug'].includes(p.id), what)
      const item = catalog.get(p.asset)
      assert.deepEqual(p.size, item.size, what)
      assert.ok(p.at.length === 3 && p.at.every(Number.isFinite) && p.yaw % 90 === 0, what)
      const bounds = box(p)
      assert.ok(bounds.every(([a,b], i) => a >= -eps && b <= s.size[i]+eps), what)
      if (item.mount === 'surface') {
        const parent = placed.get(p.on)
        assert.ok(parent, what)
        const base = box(parent)
        assert.ok([0,2].every(i => bounds[i][0] >= base[i][0]-eps && bounds[i][1] <= base[i][1]+eps), what)
        const top = fit[parent.asset]?.top ?? parent.size[1]
        assert.ok(Math.abs(parent.at[1]+top-p.at[1]) < eps, what)
      } else {
        assert.equal(p.on, item.mount, what)
        assert.equal(p.at[p.on === 'wall' ? 2 : 1], 0, what)
      }
      for (const q of placed.values()) {
        if (p.on === q.id || [p.on, q.on].includes('rug')) continue
        const other = box(q)
        assert.ok(bounds.some(([a,b], i) => b <= other[i][0]+eps || a >= other[i][1]-eps), what+' / '+q.id)
      }
      placed.set(p.id, p)
    }
  }
})

test('seat, bedside and sofa groups fit in metres', () => {
  for (const s of sets) {
    const one = role => s.items.find(p => p.role === role)
    if (['dining', 'study'].includes(s.room)) {
      const top = fit[(one('desk') || one('table')).asset].top
      const chairs = s.items.filter(p => p.role === 'chair')
      assert.ok(chairs.length >= (s.room === 'study' ? 1 : 2))
      for (const p of chairs) {
        const gap = top - fit[p.asset].seat
        assert.ok(gap >= .28-eps && gap <= .32+eps, s.id)
      }
    }
    if (s.room === 'bedroom') {
      const stands = s.items.filter(p => p.role === 'nightstand')
      assert.equal(stands.length, 2)
      for (const p of stands) assert.ok(Math.abs(p.size[1] - fit[one('bed').asset].mattress) <= .1+eps, s.id)
    }
    if (s.room === 'living') {
      const sofa = box(one('sofa')), rug = box(one('rug'))
      const front = sofa[2][1]
      assert.ok(rug[0][0] <= sofa[0][0] && rug[0][1] >= sofa[0][1], s.id)
      assert.ok(rug[2][0] <= front-.2 && rug[2][1] > front, s.id)
      const gap = box(one('coffee-table'))[2][0] - front
      assert.ok(gap >= .35 && gap <= .45, s.id)
    }
  }
})

test('swap data covers every asset and chooses the nearest compatible piece in each style', () => {
  assert.deepEqual(new Set(Object.keys(swap)), new Set(catalog.keys()))
  for (const a of items) {
    const distances = new Map()
    for (const b of items) {
      if (b.mount !== a.mount || a.function.join('/') !== b.function.join('/')) continue
      const diff = a.size.map((v,i) => Math.abs(v-b.size[i]) / Math.max(v, .1))
      if (diff.some(d => d > .25)) continue
      if (Object.entries(fit[a.id] ?? {}).some(([k, y]) =>
        !(Math.abs(fit[b.id]?.[k] - y) <= (k === 'mattress' ? .1 : .010001)))) continue
      distances.set(b.id, Math.hypot(...diff))
    }
    for (const style of [...styles, 'basic']) {
      const targets = [...distances.keys()].filter(k => catalog.get(k).styles.includes(style))
      const id = swap[a.id][style]
      if (!targets.length) assert.equal(id, undefined)
      else {
        assert.ok(targets.includes(id), a.id+' / '+style)
        assert.equal(distances.get(id), Math.min(...targets.map(k => distances.get(k))))
        if (a.styles.includes(style)) assert.equal(id, a.id)
      }
    }
  }
})

test('sparse set swaps retain matching heights and support sizes', () => {
  for (const s of sets) {
    assert.ok(!s.swap[s.style])
    for (const style of styles) {
      const changes = s.swap[style] ?? {}
      const chosen = Object.fromEntries(s.items.map(p => [p.id, changes[p.id] ?? p.asset]))
      for (const [key, asset] of Object.entries(changes)) {
        const old = s.items.find(p => p.id === key).asset
        assert.notEqual(asset, old)
        assert.equal(asset, swap[old][style] ?? swap[old].basic)
      }
      for (const p of s.items) {
        const asset = chosen[p.id], { size, mount } = catalog.get(asset)
        if (p.role === 'nightstand') assert.ok(Math.abs(size[1]-fit[chosen.bed].mattress) <= .1+eps)
        if (p.role === 'chair' && (chosen.desk || s.room === 'dining')) {
          const gap = fit[chosen.desk ?? chosen.table].top - fit[asset].seat
          assert.ok(gap >= .28-eps && gap <= .32+eps)
        }
        if (mount === 'surface') {
          const base = catalog.get(chosen[p.on]).size
          assert.ok(size[0] <= base[0] && size[2] <= base[2])
        }
      }
    }
  }
  assert.equal(sets.find(s => s.id === 'bedroom-mid-century').swap.japanese.bed, 'mk-platform-bed')
})
