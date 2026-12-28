#!/bin/sh
# The household things of the train, room by room (three rooms at a time).
cd "$(dirname "$0")/.."; O=.work/raw/train
D="$PWD"; run(){ (cd .. && node "$D/assets/train.mjs" "$D/$O" "$1" "$2") > "$D/$O-$1.log" 2>&1; }
run 0 stove,kettle,coal,flask,enamel-mug,station-clock,straw-broom,enamel-lamp,bento & run 1 watering-can,milk-stool,cane-chair,side-table,teacup,open-book,biscuits,flower-pot,dustpan & run 3 rubber-duck,rattan-chair,folded-clothes & wait
run 5 floor-fan,big-tv,red-tv,wood-tv,boombox,home-pc,pc-keyboard,pc-speaker,video-recorder,game-console,game-pad,handheld-game,star-quilt-bed,jointed-bear,toy-biplane,toy-train,tin-robot,globe,shelf-rocket,puzzle-cube,radio-clock,book-row,oak-desk,school-chair-steel,bookcase,tv-cabinet,pleated-lamp,ceiling-bowl,work-lamp-nickel,banker-lamp,mushroom-lamp,tulip-sconce,carriage-sconce,oval-sconce,backpack,canvas-shoes,tape-recorder,toy-box,laundry-basket,saturn-v,space-shuttle,planet-mobile,telescope,flannel-shirt &
run 6 school-desk,school-chair,desk-vase,reading-table,ball-basket,wood-stool,umbrella,potted-ivy,class-cupboard,plush-bunny,mary-janes & run 7 web-computer,office-chair & wait
run 8 console-tv,front-tv,small-tv,box-tv,studio-monitor,tape-deck,armchair,camcorder,film-projector,pendant-lamp & wait
