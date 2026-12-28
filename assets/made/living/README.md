# Living collection

The catalogue has 95 objects. Select a thumbnail to open its GLB. Each name and ID comes from [things.json](things.json).

## Building and checking

Run these from the doll-house builder root. The second check also needs the generated GLBs, WebP thumbnails and measurements.

```sh
python3 assets/made/living/check.py
DH_DEVICE=CPU python3 assets/try.py mk-tripod-lamp,mk-paper-lantern,mk-ceramic-lamp,mk-wall-reader,mk-bollard
python3 assets/made/living/check.py --exports
```

[make.py](make.py) contains the builders. [living_tools.py](living_tools.py) builds meshes in metres with Z up, paints packed colour maps, and splits normals at sharp edges. Run the builders through the shared asset queue so the CPU renders take turns.

## Viewing notes

The fixed ceiling camera shows very little of the LED panel and downlight faces. The mirror finishes need room geometry to reflect. Close views of the foliage, aquarium fish, folded textiles and woven basket show the limits of the mesh detail. The hanging pieces, clothes and cushions have fixed shapes.

## Catalogue

### Lamps

| Item | Item | Item | Item |
| --- | --- | --- | --- |
| [![Tripod linen floor lamp](../../../web/public/thumbs/mk-tripod-lamp.webp)](../../../web/public/items/mk-tripod-lamp.glb)<br>Tripod linen floor lamp<br>`mk-tripod-lamp` | [![Slim reading floor lamp](../../../web/public/thumbs/mk-reading-floor.webp)](../../../web/public/items/mk-reading-floor.glb)<br>Slim reading floor lamp<br>`mk-reading-floor` | [![Paper lantern · 50 cm](../../../web/public/thumbs/mk-paper-lantern.webp)](../../../web/public/items/mk-paper-lantern.glb)<br>Paper lantern · 50 cm<br>`mk-paper-lantern` | [![Opal globe pendant](../../../web/public/thumbs/mk-opal-pendant.webp)](../../../web/public/items/mk-opal-pendant.glb)<br>Opal globe pendant<br>`mk-opal-pendant` |
| [![Linear dining pendant · 1.2 m](../../../web/public/thumbs/mk-linear-pendant.webp)](../../../web/public/items/mk-linear-pendant.glb)<br>Linear dining pendant · 1.2 m<br>`mk-linear-pendant` | [![Five-globe cluster pendant](../../../web/public/thumbs/mk-cluster-pendant.webp)](../../../web/public/items/mk-cluster-pendant.glb)<br>Five-globe cluster pendant<br>`mk-cluster-pendant` | [![Round flush ceiling light](../../../web/public/thumbs/mk-flush-light.webp)](../../../web/public/items/mk-flush-light.glb)<br>Round flush ceiling light<br>`mk-flush-light` | [![Square LED panel](../../../web/public/thumbs/mk-led-panel.webp)](../../../web/public/items/mk-led-panel.glb)<br>Square LED panel<br>`mk-led-panel` |
| [![Four adjustable track spots](../../../web/public/thumbs/mk-spot-track.webp)](../../../web/public/items/mk-spot-track.glb)<br>Four adjustable track spots<br>`mk-spot-track` | [![Recessed downlight](../../../web/public/thumbs/mk-downlight.webp)](../../../web/public/items/mk-downlight.glb)<br>Recessed downlight<br>`mk-downlight` | [![Celadon table lamp](../../../web/public/thumbs/mk-ceramic-lamp.webp)](../../../web/public/items/mk-ceramic-lamp.glb)<br>Celadon table lamp<br>`mk-ceramic-lamp` | [![Spring clamp desk lamp](../../../web/public/thumbs/mk-clamp-lamp.webp)](../../../web/public/items/mk-clamp-lamp.glb)<br>Spring clamp desk lamp<br>`mk-clamp-lamp` |
| [![Portable table lamp](../../../web/public/thumbs/mk-portable-lamp.webp)](../../../web/public/items/mk-portable-lamp.glb)<br>Portable table lamp<br>`mk-portable-lamp` | [![Wall reading lamp](../../../web/public/thumbs/mk-wall-reader.webp)](../../../web/public/items/mk-wall-reader.glb)<br>Wall reading lamp<br>`mk-wall-reader` | [![Brass picture light](../../../web/public/thumbs/mk-picture-light.webp)](../../../web/public/items/mk-picture-light.glb)<br>Brass picture light<br>`mk-picture-light` | [![Three beeswax candles](../../../web/public/thumbs/mk-candle-trio.webp)](../../../web/public/items/mk-candle-trio.glb)<br>Three beeswax candles<br>`mk-candle-trio` |
| [![Festoon string lights · 3 m](../../../web/public/thumbs/mk-string-lights.webp)](../../../web/public/items/mk-string-lights.glb)<br>Festoon string lights · 3 m<br>`mk-string-lights` | [![Outdoor cage wall lamp](../../../web/public/thumbs/mk-outdoor-sconce.webp)](../../../web/public/items/mk-outdoor-sconce.glb)<br>Outdoor cage wall lamp<br>`mk-outdoor-sconce` | [![Garden bollard light](../../../web/public/thumbs/mk-bollard.webp)](../../../web/public/items/mk-bollard.glb)<br>Garden bollard light<br>`mk-bollard` |  |

### Rugs

| Item | Item | Item | Item |
| --- | --- | --- | --- |
| [![Plain wool rug · 2 × 3 m](../../../web/public/thumbs/mk-wool-rug.webp)](../../../web/public/items/mk-wool-rug.glb)<br>Plain wool rug · 2 × 3 m<br>`mk-wool-rug` | [![Round braided jute rug · 1.6 m](../../../web/public/thumbs/mk-jute-rug.webp)](../../../web/public/items/mk-jute-rug.glb)<br>Round braided jute rug · 1.6 m<br>`mk-jute-rug` | [![Woven runner · 0.8 × 2.5 m](../../../web/public/thumbs/mk-hall-runner.webp)](../../../web/public/items/mk-hall-runner.glb)<br>Woven runner · 0.8 × 2.5 m<br>`mk-hall-runner` | [![Berber diamond rug · 1.6 × 2.3 m](../../../web/public/thumbs/mk-berber-rug.webp)](../../../web/public/items/mk-berber-rug.glb)<br>Berber diamond rug · 1.6 × 2.3 m<br>`mk-berber-rug` |
| [![Rainbow play rug](../../../web/public/thumbs/mk-play-rug.webp)](../../../web/public/items/mk-play-rug.glb)<br>Rainbow play rug<br>`mk-play-rug` | [![Terry bath mat](../../../web/public/thumbs/mk-bath-mat.webp)](../../../web/public/items/mk-bath-mat.glb)<br>Terry bath mat<br>`mk-bath-mat` | [![Coir door mat](../../../web/public/thumbs/mk-door-mat.webp)](../../../web/public/items/mk-door-mat.glb)<br>Coir door mat<br>`mk-door-mat` |  |

### Soft furnishings

| Item | Item | Item | Item |
| --- | --- | --- | --- |
| [![Folded fringed throw](../../../web/public/thumbs/mk-folded-throw.webp)](../../../web/public/items/mk-folded-throw.glb)<br>Folded fringed throw<br>`mk-folded-throw` | [![Stack of folded towels](../../../web/public/thumbs/mk-towel-stack.webp)](../../../web/public/items/mk-towel-stack.glb)<br>Stack of folded towels<br>`mk-towel-stack` | [![Pair of piped cushions](../../../web/public/thumbs/mk-cushion-pair.webp)](../../../web/public/items/mk-cushion-pair.glb)<br>Pair of piped cushions<br>`mk-cushion-pair` | [![Ochre bean cushion](../../../web/public/thumbs/mk-bean-cushion.webp)](../../../web/public/items/mk-bean-cushion.glb)<br>Ochre bean cushion<br>`mk-bean-cushion` |
| [![Waffle bathrobe on hook](../../../web/public/thumbs/mk-bathrobe.webp)](../../../web/public/items/mk-bathrobe.glb)<br>Waffle bathrobe on hook<br>`mk-bathrobe` |  |  |  |

### Decoration, books and fruit

| Item | Item | Item | Item |
| --- | --- | --- | --- |
| [![Estuary · oak frame](../../../web/public/thumbs/mk-estuary-print.webp)](../../../web/public/items/mk-estuary-print.glb)<br>Estuary · oak frame<br>`mk-estuary-print` | [![Clay study · walnut frame](../../../web/public/thumbs/mk-clay-print.webp)](../../../web/public/items/mk-clay-print.glb)<br>Clay study · walnut frame<br>`mk-clay-print` | [![Tidal lines · black frame](../../../web/public/thumbs/mk-tide-print.webp)](../../../web/public/items/mk-tide-print.glb)<br>Tidal lines · black frame<br>`mk-tide-print` | [![Cork pinboard with notes](../../../web/public/thumbs/mk-pinboard.webp)](../../../web/public/items/mk-pinboard.glb)<br>Cork pinboard with notes<br>`mk-pinboard` |
| [![Brass round wall mirror](../../../web/public/thumbs/mk-wall-mirror.webp)](../../../web/public/items/mk-wall-mirror.glb)<br>Brass round wall mirror<br>`mk-wall-mirror` | [![Arched standing mirror](../../../web/public/thumbs/mk-arch-mirror.webp)](../../../web/public/items/mk-arch-mirror.glb)<br>Arched standing mirror<br>`mk-arch-mirror` | [![Stack of art books](../../../web/public/thumbs/mk-art-books.webp)](../../../web/public/items/mk-art-books.glb)<br>Stack of art books<br>`mk-art-books` | [![Modern books · 40 cm](../../../web/public/thumbs/mk-book-row.webp)](../../../web/public/items/mk-book-row.glb)<br>Modern books · 40 cm<br>`mk-book-row` |
| [![Candle tray with river stones](../../../web/public/thumbs/mk-candle-tray.webp)](../../../web/public/items/mk-candle-tray.glb)<br>Candle tray with river stones<br>`mk-candle-tray` | [![Brass hourglass](../../../web/public/thumbs/mk-hourglass.webp)](../../../web/public/items/mk-hourglass.glb)<br>Brass hourglass<br>`mk-hourglass` | [![Wall shelf with plants](../../../web/public/thumbs/mk-plant-shelf.webp)](../../../web/public/items/mk-plant-shelf.glb)<br>Wall shelf with plants<br>`mk-plant-shelf` | [![Modern walnut wall clock](../../../web/public/thumbs/mk-modern-clock.webp)](../../../web/public/items/mk-modern-clock.glb)<br>Modern walnut wall clock<br>`mk-modern-clock` |
| [![Willow basket of blankets](../../../web/public/thumbs/mk-blanket-basket.webp)](../../../web/public/items/mk-blanket-basket.glb)<br>Willow basket of blankets<br>`mk-blanket-basket` | [![Stoneware fruit bowl](../../../web/public/thumbs/mk-fruit-bowl.webp)](../../../web/public/items/mk-fruit-bowl.glb)<br>Stoneware fruit bowl<br>`mk-fruit-bowl` | [![Vase with leafy branches](../../../web/public/thumbs/mk-branch-vase.webp)](../../../web/public/items/mk-branch-vase.glb)<br>Vase with leafy branches<br>`mk-branch-vase` | [![Dried flowers in terracotta](../../../web/public/thumbs/mk-dried-flowers.webp)](../../../web/public/items/mk-dried-flowers.glb)<br>Dried flowers in terracotta<br>`mk-dried-flowers` |

### Everyday objects

| Item | Item | Item | Item |
| --- | --- | --- | --- |
| [![Enamel waste bin](../../../web/public/thumbs/mk-waste-bin.webp)](../../../web/public/items/mk-waste-bin.glb)<br>Enamel waste bin<br>`mk-waste-bin` | [![Steel pedal bin](../../../web/public/thumbs/mk-pedal-bin.webp)](../../../web/public/items/mk-pedal-bin.glb)<br>Steel pedal bin<br>`mk-pedal-bin` | [![Broom and dustpan set](../../../web/public/thumbs/mk-broom-set.webp)](../../../web/public/items/mk-broom-set.glb)<br>Broom and dustpan set<br>`mk-broom-set` | [![Dish rack with plates](../../../web/public/thumbs/mk-dish-rack.webp)](../../../web/public/items/mk-dish-rack.glb)<br>Dish rack with plates<br>`mk-dish-rack` |
| [![Walnut knife block](../../../web/public/thumbs/mk-knife-block.webp)](../../../web/public/items/mk-knife-block.glb)<br>Walnut knife block<br>`mk-knife-block` | [![Glass pantry jars](../../../web/public/thumbs/mk-kitchen-jars.webp)](../../../web/public/items/mk-kitchen-jars.glb)<br>Glass pantry jars<br>`mk-kitchen-jars` | [![Pair of lidded pots](../../../web/public/thumbs/mk-cooking-pots.webp)](../../../web/public/items/mk-cooking-pots.glb)<br>Pair of lidded pots<br>`mk-cooking-pots` | [![Pair of wine glasses](../../../web/public/thumbs/mk-wine-glasses.webp)](../../../web/public/items/mk-wine-glasses.glb)<br>Pair of wine glasses<br>`mk-wine-glasses` |
| [![Stoneware coffee mugs](../../../web/public/thumbs/mk-coffee-mugs.webp)](../../../web/public/items/mk-coffee-mugs.glb)<br>Stoneware coffee mugs<br>`mk-coffee-mugs` | [![Table laid for two](../../../web/public/thumbs/mk-table-for-two.webp)](../../../web/public/items/mk-table-for-two.glb)<br>Table laid for two<br>`mk-table-for-two` | [![Wall spice rack](../../../web/public/thumbs/mk-spice-rack.webp)](../../../web/public/items/mk-spice-rack.glb)<br>Wall spice rack<br>`mk-spice-rack` | [![Toilet roll holder](../../../web/public/thumbs/mk-toilet-roll.webp)](../../../web/public/items/mk-toilet-roll.glb)<br>Toilet roll holder<br>`mk-toilet-roll` |
| [![Soap dispenser and toothbrush cup](../../../web/public/thumbs/mk-soap-set.webp)](../../../web/public/items/mk-soap-set.glb)<br>Soap dispenser and toothbrush cup<br>`mk-soap-set` | [![Umbrella stand with two canopies](../../../web/public/thumbs/mk-umbrella-stand.webp)](../../../web/public/items/mk-umbrella-stand.glb)<br>Umbrella stand with two canopies<br>`mk-umbrella-stand` | [![Oak coat tree](../../../web/public/thumbs/mk-coat-tree.webp)](../../../web/public/items/mk-coat-tree.glb)<br>Oak coat tree<br>`mk-coat-tree` | [![Key tray](../../../web/public/thumbs/mk-key-tray.webp)](../../../web/public/items/mk-key-tray.glb)<br>Key tray<br>`mk-key-tray` |
| [![City bicycle](../../../web/public/thumbs/mk-bicycle.webp)](../../../web/public/items/mk-bicycle.glb)<br>City bicycle<br>`mk-bicycle` | [![Folding stepladder](../../../web/public/thumbs/mk-folding-ladder.webp)](../../../web/public/items/mk-folding-ladder.glb)<br>Folding stepladder<br>`mk-folding-ladder` | [![Four-wheel suitcase](../../../web/public/thumbs/mk-suitcase.webp)](../../../web/public/items/mk-suitcase.glb)<br>Four-wheel suitcase<br>`mk-suitcase` |  |

### Plants

| Item | Item | Item | Item |
| --- | --- | --- | --- |
| [![Fiddle-leaf fig](../../../web/public/thumbs/mk-fiddle-fig.webp)](../../../web/public/items/mk-fiddle-fig.glb)<br>Fiddle-leaf fig<br>`mk-fiddle-fig` | [![Hanging pothos](../../../web/public/thumbs/mk-pothos.webp)](../../../web/public/items/mk-pothos.glb)<br>Hanging pothos<br>`mk-pothos` | [![Bird of paradise](../../../web/public/thumbs/mk-paradise.webp)](../../../web/public/items/mk-paradise.glb)<br>Bird of paradise<br>`mk-paradise` | [![Cactus garden](../../../web/public/thumbs/mk-cactus-group.webp)](../../../web/public/items/mk-cactus-group.glb)<br>Cactus garden<br>`mk-cactus-group` |
| [![Kitchen herb pots](../../../web/public/thumbs/mk-herbs.webp)](../../../web/public/items/mk-herbs.glb)<br>Kitchen herb pots<br>`mk-herbs` | [![Lavender in a planter](../../../web/public/thumbs/mk-lavender.webp)](../../../web/public/items/mk-lavender.glb)<br>Lavender in a planter<br>`mk-lavender` |  |  |

### Children and pets

| Item | Item | Item | Item |
| --- | --- | --- | --- |
| [![Wooden play kitchen](../../../web/public/thumbs/mk-toy-kitchen.webp)](../../../web/public/items/mk-toy-kitchen.glb)<br>Wooden play kitchen<br>`mk-toy-kitchen` | [![Wooden block castle](../../../web/public/thumbs/mk-block-castle.webp)](../../../web/public/items/mk-block-castle.glb)<br>Wooden block castle<br>`mk-block-castle` | [![Toy chest with bunting](../../../web/public/thumbs/mk-toy-chest.webp)](../../../web/public/items/mk-toy-chest.glb)<br>Toy chest with bunting<br>`mk-toy-chest` | [![Cotton play teepee](../../../web/public/thumbs/mk-teepee.webp)](../../../web/public/items/mk-teepee.glb)<br>Cotton play teepee<br>`mk-teepee` |
| [![Wooden rocking horse](../../../web/public/thumbs/mk-rocking-horse.webp)](../../../web/public/items/mk-rocking-horse.glb)<br>Wooden rocking horse<br>`mk-rocking-horse` | [![Sisal cat tree](../../../web/public/thumbs/mk-cat-tree.webp)](../../../web/public/items/mk-cat-tree.glb)<br>Sisal cat tree<br>`mk-cat-tree` | [![High-rim litter box](../../../web/public/thumbs/mk-litter-box.webp)](../../../web/public/items/mk-litter-box.glb)<br>High-rim litter box<br>`mk-litter-box` | [![Bolster dog bed](../../../web/public/thumbs/mk-dog-bed.webp)](../../../web/public/items/mk-dog-bed.glb)<br>Bolster dog bed<br>`mk-dog-bed` |
| [![Food and water bowls](../../../web/public/thumbs/mk-pet-bowls.webp)](../../../web/public/items/mk-pet-bowls.glb)<br>Food and water bowls<br>`mk-pet-bowls` | [![Planted aquarium with light](../../../web/public/thumbs/mk-aquarium.webp)](../../../web/public/items/mk-aquarium.glb)<br>Planted aquarium with light<br>`mk-aquarium` |  |  |

### Garden

| Item | Item | Item | Item |
| --- | --- | --- | --- |
| [![Striped garden parasol](../../../web/public/thumbs/mk-parasol.webp)](../../../web/public/items/mk-parasol.glb)<br>Striped garden parasol<br>`mk-parasol` | [![Teak sun lounger](../../../web/public/thumbs/mk-sun-lounger.webp)](../../../web/public/items/mk-sun-lounger.glb)<br>Teak sun lounger<br>`mk-sun-lounger` | [![Kettle barbecue](../../../web/public/thumbs/mk-kettle-bbq.webp)](../../../web/public/items/mk-kettle-bbq.glb)<br>Kettle barbecue<br>`mk-kettle-bbq` | [![Raised vegetable bed](../../../web/public/thumbs/mk-raised-bed.webp)](../../../web/public/items/mk-raised-bed.glb)<br>Raised vegetable bed<br>`mk-raised-bed` |
| [![Garden swing seat](../../../web/public/thumbs/mk-garden-swing.webp)](../../../web/public/items/mk-garden-swing.glb)<br>Garden swing seat<br>`mk-garden-swing` | [![Garden hose reel](../../../web/public/thumbs/mk-hose-reel.webp)](../../../web/public/items/mk-hose-reel.glb)<br>Garden hose reel<br>`mk-hose-reel` | [![Gingham picnic blanket](../../../web/public/thumbs/mk-picnic-blanket.webp)](../../../web/public/items/mk-picnic-blanket.glb)<br>Gingham picnic blanket<br>`mk-picnic-blanket` |  |

### Additional household objects

| Item | Item | Item | Item |
| --- | --- | --- | --- |
| [![Felt house slippers](../../../web/public/thumbs/mk-felt-slippers.webp)](../../../web/public/items/mk-felt-slippers.glb)<br>Felt house slippers<br>`mk-felt-slippers` | [![Oak-lidded tissue box](../../../web/public/thumbs/mk-tissue-box.webp)](../../../web/public/items/mk-tissue-box.glb)<br>Oak-lidded tissue box<br>`mk-tissue-box` | [![Amber plant mister](../../../web/public/thumbs/mk-plant-mister.webp)](../../../web/public/items/mk-plant-mister.glb)<br>Amber plant mister<br>`mk-plant-mister` | [![Bedside carafe and tumbler](../../../web/public/thumbs/mk-night-carafe.webp)](../../../web/public/items/mk-night-carafe.glb)<br>Bedside carafe and tumbler<br>`mk-night-carafe` |
| [![Pencil cup with scissors](../../../web/public/thumbs/mk-pencil-cup.webp)](../../../web/public/items/mk-pencil-cup.glb)<br>Pencil cup with scissors<br>`mk-pencil-cup` | [![Pour-over coffee set](../../../web/public/thumbs/mk-pour-over.webp)](../../../web/public/items/mk-pour-over.glb)<br>Pour-over coffee set<br>`mk-pour-over` |  |  |

## Sources

All meshes, prints, rug patterns, grain, leaf veins, weave and other colour maps were generated in this folder with Python and NumPy. No external models, images or fonts are used.
