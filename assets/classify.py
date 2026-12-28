"""Check the hand-sorted catalogue with python3 assets/classify.py."""
import json
import re
from collections import defaultdict
from pathlib import Path

SOURCE = Path(__file__).with_name('classify.json')
PUBLIC = SOURCE.resolve().parents[1] / 'web/public'
MAIN = 'sit sleep eat work store cook wash light av machines soft wall tabletop plants outdoors children animals'.split()
STYLES = 'nordic japanese mid-century modern classic industrial cottage playful hand-painted'.split()

# The bounds include backrests, headboards and things already on a tabletop.
SEAT = {
    'dc-cane-chair': .476, 'dc-school-chair': .433, 'dc-school-chair-steel': .447,
    'mk-dining-chair': .514, 'mk-fork-chair': .464, 'mk-shell-chair': .450,
    'mk-task-chair': .501, 'ph-dining-chair-02': .450, 'ph-schoolchair-01': .504,
    'ph-painted-wooden-chair-01': .447, 'ph-painted-wooden-chair-02': .585,
    'ph-plastic-monobloc-chair-01': .443,
}
TOP = {
    'dc-reading-table': .733, 'dc-oak-desk': .743, 'dh-gaming-desk': .720,
    'dh-long-desk': .740, 'mk-writing-desk': .747, 'ph-metal-office-desk': .788,
    'ph-schooldesk-01': .883, 'dh-dining-table': .721, 'mk-extension-table': .749,
    'mk-oak-table': .750, 'ph-dining-table': .814, 'ph-round-wooden-table-01': 1.005,
    'ph-round-wooden-table-02': .746, 'ph-wooden-table-02': .800,
}
MATTRESS = {
    'dc-star-quilt-bed': .685, 'mk-double-bed': .59, 'mk-platform-bed': .51,
    'mk-single-bed': .58, 'ph-gothicbed-01': .44, 'mk-junior-bed': .36,
}
FIT = {key: {kind: value} for kind, heights in
       [('seat', SEAT), ('top', TOP), ('mattress', MATTRESS)] for key, value in heights.items()}


def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f'Duplicate key {key}')
        result[key] = value
    return result


def classify(items):
    data = json.loads(SOURCE.read_text(), object_pairs_hook=unique)
    ids = {item['id'] for item in items}
    if len(ids) != len(items):
        raise ValueError('Duplicate catalogue id')
    if ids != data.keys():
        raise ValueError(f'Missing classifications {sorted(ids-data.keys())}, unknown ids {sorted(data.keys()-ids)}')
    for key, row in data.items():
        if not isinstance(row, dict) or row.keys() != {'function', 'styles'}:
            raise ValueError(f'{key} needs function and styles')
        fn, styles = row['function'], row['styles']
        if not (isinstance(fn, list) and len(fn) == 2 and fn[0] in MAIN
                and isinstance(fn[1], str) and re.fullmatch('[a-z]+(-[a-z]+)*', fn[1])):
            raise ValueError(f'{key} has an invalid function {fn}')
        if styles != ['basic'] and not (isinstance(styles, list) and styles
                and all(s in STYLES for s in styles) and len(set(styles)) == len(styles)):
            raise ValueError(f'{key} has invalid styles {styles}')
    for item in items:
        item.update(data[item['id']])


def swaps(items):
    groups = defaultdict(list)
    for item in items:
        groups[(*item['function'], item['mount'])].append(item)
    result = {}
    for group in groups.values():
        for item in group:
            key = item['id']
            best = {}
            for other in group:
                target = other['id']
                # Thin rugs and wall art may differ by a few millimetres.
                delta = [abs(a-b) / max(a, .1) for a, b in zip(item['size'], other['size'])]
                if max(delta) > .25:
                    continue
                if any(abs(y - FIT.get(target, {}).get(kind, -1)) > (.1 if kind == 'mattress' else .010001)
                       for kind, y in FIT.get(key, {}).items()):
                    continue
                rank = (sum(d*d for d in delta), key != target, target)
                for style in other['styles']:
                    if style not in best or rank < best[style]:
                        best[style] = rank
            result[key] = {style: rank[2] for style, rank in best.items()}
    return result


def collections(items):
    sizes = {i['id']: i['size'] for i in items}
    mounts = {i['id']: i['mount'] for i in items}
    sets = []

    def part(role, asset, x=0, z=None, yaw=0, y=0, on=None):
        w, h, d = sizes[asset]
        if yaw % 180:
            w, d = d, w
        mount = mounts[asset]
        if z is None:
            z = 0 if mount == 'wall' else d/2
        return dict(role=role, asset=asset, at=[x, y, z], yaw=yaw,
                    on=on or mount, size=sizes[asset])

    def group(room, style, zh, en, *parts):
        # The back left corner is (0,0). Wall pieces can share the same baseline.
        placed = {}
        left = float('inf')
        right = depth = height = 0
        for p in parts:
            key = p['role']
            count = sum(o['role'] == key for o in placed.values())
            p['id'] = key + str(count+1) if count or key in ('wall', 'floor', 'rug', 'ceiling') else key
            w, h, d = p['size']
            if p['yaw'] % 180:
                w, d = d, w
            x, y, z = p['at']
            if mounts[p['asset']] == 'surface':
                base = placed[p['on']]
                bx, by, bz = base['at']
                x, y, z = x+bx, by+TOP.get(base['asset'], base['size'][1]), z+bz
                p['at'] = [x, y, z]
            left, right = min(left, x-w/2), max(right, x+w/2)
            depth = max(depth, z + (d if p['on'] == 'wall' else d/2))
            height = max(height, y+h)
            placed[p['id']] = p
        for p in parts:
            x, y, z = p['at']
            p['at'] = [round(x-left, 4), round(y, 4), round(z, 4)]
        sets.append(dict(id=room+'-'+style, room=room, style=style, zh=zh, en=en,
                         size=[round(v, 4) for v in (right-left, height, depth)], items=parts))

    for style, zh, en, sofa, table, rug, lamp, art in [
        ('nordic', '羊毛和浅木', 'Wool and pale wood', 'mk-loveseat', 'dh-coffee-table',
         'mk-berber-rug', 'mk-tripod-lamp', 'mk-estuary-print'),
        ('japanese', '低几茶席', 'Low tea table', 'mk-three-sofa', 'ph-chinese-tea-table',
         'mk-wool-rug', 'mk-tripod-lamp', 'mk-estuary-print'),
        ('mid-century', '蓝沙发和胡桃木', 'Teal and walnut', 'mk-sofa-bed', 'dh-coffee-table',
         'mk-wool-rug', 'mk-reading-floor', 'mk-clay-print'),
        ('modern', '石面茶几', 'Stone coffee table', 'mk-sofa-bed', 'mk-marble-table',
         'mk-wool-rug', 'mk-reading-floor', 'mk-tide-print'),
        ('classic', '雕花会客厅', 'Carved drawing room', 'ph-sofa-03', 'ph-coffeetable-01',
         'mk-wool-rug', 'dc-tulip-sconce', 'ph-fancy-picture-frame-02'),
        ('industrial', '黑皮沙发', 'Black leather', 'ph-sofa-02', 'mk-nest-tables',
         'mk-wool-rug', 'ph-industrial-wall-lamp', 'dc-station-clock'),
    ]:
        w, h, d = sizes[sofa]
        group('living', style, zh, en, part('sofa', sofa),
              part('rug', rug, 0, d-.32+sizes[rug][0]/2, 90),
              part('coffee-table', table, 0, d+.40+sizes[table][2]/2),
              part('lamp', lamp, (w+sizes[lamp][0])/2+.12, y=1.45 if mounts[lamp]=='wall' else 0),
              part('art', art, y=max(1.22, h+.25)))

    for style, zh, en, bed, stand, lamp, art, rug in [
        ('japanese', '橡木地台', 'Oak platform', 'mk-platform-bed', 'dh-nightstand',
         'mk-ceramic-lamp', 'mk-estuary-print', 'mk-jute-rug'),
        ('mid-century', '胡桃木床头', 'Walnut bedside', 'mk-double-bed', 'mk-nightstand',
         'mk-ceramic-lamp', 'mk-clay-print', 'mk-wool-rug'),
        ('modern', '双人床和圆灯', 'Double bed and dome', 'mk-double-bed', 'mk-nightstand',
         'dc-mushroom-lamp', 'mk-tide-print', 'mk-wool-rug'),
        ('cottage', '星星被子', 'Star quilt', 'dc-star-quilt-bed', 'ph-painted-wooden-nightstand',
         'mk-ceramic-lamp', 'ph-hanging-picture-frame-03', 'mk-jute-rug'),
        ('classic', '深色四柱床', 'Dark four-poster', 'ph-gothicbed-01', 'dh-nightstand',
         'ph-vintage-oil-lamp', 'ph-fancy-picture-frame-02', 'mk-wool-rug'),
    ]:
        w, h, d = sizes[bed]
        offset = (w+sizes[stand][0])/2+.12
        group('bedroom', style, zh, en, part('bed', bed),
              part('nightstand', stand, -offset), part('nightstand', stand, offset),
              part('lamp', lamp, 0, 0, on='nightstand'), part('art', art, y=h+.16),
              part('rug', rug, 0, d+.04 if rug=='mk-jute-rug' else d-.35, 90))

    for style, zh, en, table, chair, centre, pairs in [
        ('nordic', '四人橡木桌', 'Oak table for four', 'mk-oak-table', 'mk-fork-chair', 'mk-fruit-bowl', 2),
        ('japanese', '两人圆桌', 'Round table for two', 'mk-extension-table', 'mk-fork-chair', 'dc-desk-vase', 1),
        ('mid-century', '橘色餐椅', 'Tangerine chairs', 'mk-oak-table', 'mk-shell-chair', 'mk-candle-tray', 2),
        ('cottage', '白漆餐椅', 'White country chairs', 'mk-oak-table', 'ph-painted-wooden-chair-01', 'ph-jug-01', 2),
        ('industrial', '深木小餐桌', 'Dark bistro table', 'ph-round-wooden-table-02', 'ph-dining-chair-02', 'dc-enamel-mug', 1),
    ]:
        w, _, d = sizes[table]
        gap = sizes[chair][2]+.10
        chairs = [part('chair', chair, x, z, yaw) for x in ([-w/4, w/4] if pairs==2 else [0])
                  for z, yaw in [(gap/2, 0), (1.5*gap+d, 180)]]
        group('dining', style, zh, en, part('table', table, 0, gap+d/2),
              *chairs, part('centre', centre, 0, 0, on='table'))

    for style, zh, en, desk, chair, lamp, book, art in [
        ('nordic', '阅读书桌', 'Reading desk', 'mk-writing-desk', 'mk-fork-chair',
         'mk-clamp-lamp', 'dc-open-book', 'mk-pinboard'),
        ('mid-century', '橡木写字台', 'Oak writing desk', 'dc-oak-desk', 'mk-shell-chair',
         'dc-work-lamp-nickel', 'dc-open-book', 'mk-clay-print'),
        ('industrial', '金属办公桌', 'Steel office', 'ph-metal-office-desk', 'mk-task-chair',
         'mk-clamp-lamp', 'ph-classic-laptop', 'dc-station-clock'),
        ('modern', '白色电脑桌', 'White computer desk', 'mk-writing-desk', 'mk-shell-chair',
         'dc-mushroom-lamp', 'mk-slim-laptop', 'mk-tide-print'),
    ]:
        w, _, d = sizes[desk]
        seat_x = -.18 if desk=='mk-writing-desk' else 0
        group('study', style, zh, en, part('desk', desk),
              part('chair', chair, seat_x, d+.11+sizes[chair][2]/2, 180),
              part('lamp', lamp, .30*w, 0, on='desk'), part('work', book, seat_x, .065, on='desk'),
              part('decoration', art, y=1.43))
    for style, zh, en, fridge, prep, end, small in [
        ('nordic', '浅绿备餐台', 'Sage counters', 'mk-tall-fridge', 'mk-drawers-60', 'mk-base-60', 'mk-kitchen-jars'),
        ('mid-century', '薄荷绿冰箱', 'Mint fridge', 'dh-fridge', 'mk-base-60', 'mk-drawers-60', 'mk-toaster'),
        ('cottage', '乡间烘焙台', 'Country baking', 'dh-fridge', 'mk-drawers-60', 'mk-drawers-60', 'mk-stand-mixer'),
    ]:
        above = {'nordic': ('mk-wall-80', 1.55), 'mid-century': ('ph-wall-clock', 1.72),
                 'cottage': ('mk-spice-rack', 1.48)}[style]
        hood = 'dh-cooker-hood' if style=='cottage' else 'mk-cooker-hood'
        group('kitchen', style, zh, en,
              part('fridge', fridge, -.04-sizes[fridge][0]/2),
              part('sink', 'mk-sink-80', .40), part('prep', prep, 1.10),
              part('range', 'mk-hob-60', 1.70), part('counter', end, 2.30),
              part('decoration', above[0], .40, y=above[1]),
              part('upper', 'mk-wall-60', 1.10, y=1.55), part('hood', hood, 1.70, y=1.60),
              part('upper', 'mk-wall-60', 2.30, y=1.55), part('appliance', small, 0, 0, on='counter'))

    for style, zh, en, bath, mirror, extra in [
        ('nordic', '浅木淋浴间', 'Oak shower room', 'mk-corner-shower', 'mk-mirror-cabinet', 'mk-towel-ladder'),
        ('japanese', '泡澡和竹篮', 'Soak and unwind', 'mk-freestanding-bath', 'mk-wall-mirror', 'mk-linen-hamper'),
        ('modern', '玻璃淋浴间', 'Glass shower', 'mk-walk-in', 'mk-wall-mirror', 'mk-linen-tower'),
    ]:
        group('bathroom', style, zh, en, part('toilet', 'mk-modern-toilet', .45),
              part('basin', 'mk-basin-vanity', 1.43), part('mirror', mirror, 1.43, y=1.17),
              part('mat', 'mk-bath-mat', 1.43, .86), part('storage', extra, 1.96+sizes[extra][0]/2),
              part('bath' if bath.endswith('bath') else 'shower', bath, 2.03+sizes[extra][0]+sizes[bath][0]/2))

    for style, zh, en, bench, storage, wall, mat in [
        ('nordic', '换鞋长凳', 'Shoe bench', 'mk-hall-bench', 'mk-shoe-cabinet', 'mk-wall-mirror', 'mk-jute-rug'),
        ('mid-century', '回家挂衣', 'Coats and keys', 'mk-hall-bench', 'mk-umbrella-stand', 'mk-coat-hooks', 'mk-hall-runner'),
        ('cottage', '木凳和挂钩', 'Pew and hooks', 'ph-painted-wooden-bench', 'mk-shoe-cabinet', 'mk-coat-hooks', 'mk-door-mat'),
    ]:
        group('entry', style, zh, en, part('bench', bench),
              part('storage', storage, (sizes[bench][0]+sizes[storage][0])/2+.08),
              part('decoration', wall, y=1.54 if wall=='mk-coat-hooks' else 1.09),
              part('mat', mat, 0, sizes[bench][2]+sizes[mat][0]/2+.04, 90 if mat=='mk-hall-runner' else 0))

    def row(room, style, zh, en, parts, gap=.12, extras=()):
        x, placed = 0, []
        for role, key in parts:
            w = sizes[key][0]
            placed.append(part(role, key, x+w/2))
            x += w+gap
        group(room, style, zh, en, *placed, *extras)

    for style, zh, en, bed, toy, shelf, rug in [
        ('nordic', '木马和双层床', 'Rocking horse and bunks', 'mk-bunk-bed', 'mk-rocking-horse', 'mk-book-sling', 'mk-berber-rug'),
        ('playful', '彩虹游戏角', 'Rainbow play corner', 'mk-junior-bed', 'mk-toy-kitchen', 'mk-toy-chest', 'mk-play-rug'),
        ('cottage', '小木屋午睡', 'Cottage nap', 'mk-drawer-daybed', 'mk-rocking-horse', 'mk-toy-chest', 'mk-jute-rug'),
    ]:
        row('kids', style, zh, en, [('bed', bed), ('books' if shelf=='mk-book-sling' else 'toys', shelf),
                                    ('play', toy)], gap=.25, extras=[
            part('rug', rug, sizes[bed][0]+.98, 1.38),
        ])

    for style, zh, en, side, storage, art in [
        ('nordic', '婴儿床和绘本', 'First picture books', 'mk-nursing-rocker', 'mk-book-sling', 'mk-estuary-print'),
        ('japanese', '婴儿床和软凳', 'Cot and pouf', 'mk-boucle-pouf', 'mk-drawer-chest', 'mk-estuary-print'),
        ('cottage', '婴儿床和摇椅', 'Cot and rocker', 'ph-rockingchair-01', 'mk-toy-chest', 'ph-hanging-picture-frame-03'),
    ]:
        row('nursery', style, zh, en, [('seat', side), ('crib', 'mk-baby-cot'), ('storage', storage)],
            gap=.24, extras=[part('art', art, sizes[side][0]/2, y=1.38)])

    for style, zh, en, storage, tool in [
        ('nordic', '洗衣和收纳', 'Laundry and linen', 'mk-linen-tower', 'mk-linen-hamper'),
        ('industrial', '金属置物架', 'Steel shelving', 'ph-steel-frame-shelves-01', 'mk-folding-ladder'),
        ('modern', '洗衣和晾衣', 'Wash and hang', 'mk-clothes-rail', 'mk-dehumidifier'),
    ]:
        row('laundry', style, zh, en, [('washer', 'mk-washing-machine'), ('dryer', 'mk-tumble-dryer'),
                                       ('storage', storage), ('utility', tool)], gap=.055)

    row('balcony', 'japanese', '藤椅午餐角', 'Rattan lunch corner', [
        ('chair', 'dc-rattan-chair'), ('table', 'ph-side-table-01'), ('plant', 'dh-olive-tree')],
        extras=[part('lunch', 'dc-bento', 0, 0, on='table')])
    row('balcony', 'cottage', '阳台早餐', 'Balcony breakfast', [
        ('plant', 'mk-lavender'), ('bistro', 'ph-outdoor-table-chair-set-01'), ('plant', 'ph-potted-plant-02')])
    row('balcony', 'nordic', '长凳和绿叶', 'Potted greens', [
        ('plant', 'dh-snake-plant'), ('bench', 'dh-garden-bench'), ('plant', 'mk-fiddle-fig')])
    row('garden', 'cottage', '花丛秋千', 'Flower garden swing', [
        ('flowers', 'fs-hydrangea'), ('swing', 'mk-garden-swing'), ('flowers', 'fs-azalea')], gap=.30)
    row('garden', 'japanese', '竹篱小憩', 'Bamboo retreat', [
        ('fern', 'fs-garden-fern'), ('screen', 'fs-bamboo-screen'), ('shrub', 'fs-azalea')],
        extras=[part('bench', 'dh-garden-bench', 2.10, 1.35)])
    row('garden', 'hand-painted', '雏菊和小矮人', 'Gnome among daisies', [
        ('flowers', 'fs-daisies'), ('gnome', 'ph-garden-gnome'), ('flowers', 'fs-hydrangea'),
        ('foliage', 'fs-hosta')])
    return sets


def set_swaps(group, index, sizes):
    # A nearest match in isolation can spoil the height of a pair.
    original = {p['id']: p['asset'] for p in group['items']}
    result = {}
    for style in STYLES:
        if style == group['style']:
            continue
        choice = {key: index[a].get(style, index[a].get('basic', a)) for key, a in original.items()}
        if group['room'] == 'bedroom':
            if abs(MATTRESS[choice['bed']] - sizes[choice['nightstand']][1]) > .100001:
                for key in ('bed', 'nightstand', 'nightstand2'):
                    choice[key] = original[key]
        if group['room'] in ('study', 'dining'):
            desk = 'desk' if 'desk' in choice else 'table'
            if not .279999 <= TOP[choice[desk]] - SEAT[choice['chair']] <= .320001:
                for p in group['items']:
                    if p['role'] in (desk, 'chair'):
                        choice[p['id']] = p['asset']
        changes = {key: asset for key, asset in choice.items() if asset != original[key]}
        if changes:
            result[style] = changes
    return result


def publish(items):
    classify(items)
    index = swaps(items)
    sizes = {i['id']: i['size'] for i in items}
    groups = collections(items)
    for group in groups:
        group['swap'] = set_swaps(group, index, sizes)
    data = dict(version=1, styles=STYLES, sets=groups, fit=FIT, swap=index)
    (PUBLIC / 'sets.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n')


if __name__ == '__main__':
    items = json.loads((PUBLIC / 'catalogue.json').read_text())['items']
    classify(items)
    print(len(items), 'items classified')
