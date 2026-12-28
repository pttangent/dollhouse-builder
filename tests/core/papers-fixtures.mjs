export const catalogue = {items:[
  {id:'bed',en:'Double bed',category:'bed',size:[1.6,.58,2],mount:'floor',licence:'CC0'},
  {id:'worktop',en:'Kitchen counter',size:[1.2,.85,.6],mount:'floor',licence:'CC0'},
  {id:'sink',en:'Sink',size:[.8,.85,.6],mount:'floor',licence:'CC0'},
  {id:'dc-chair',en:'Oak chair',zh:'木椅',size:[.5,.9,.48],mount:'floor',source:'Collection',credit:'A, "B"',url:'https://example.org/chair'},
  {id:'light',en:'Pendant',size:[.35,.35,.35],mount:'ceiling',lamp:{at:[[0,-.2,0]]},licence:'CC0'},
  {id:'sofa',en:'Sofa',size:[2,.9,.84],mount:'floor',licence:'CC0'}
]}

export const studio = {
  version:1,name:'Courtyard studio',
  rooms:[{id:'studio',name:'Studio',use:'living',poly:[[0,0],[6,0],[6,4.6],[0,4.6]],
    floor:'ash',wall:'lime',walls:{1:'tile'}}],
  openings:[
    {id:'D1',room:'studio',edge:2,kind:'door',at:1.1},
    {id:'W1',room:'studio',edge:0,kind:'window',at:3.8,width:2},
    {id:'W2',room:'studio',edge:3,kind:'window',at:1.8,width:1.3}
  ],
  items:[
    {id:'b1',asset:'bed',room:'studio',at:[1.45,0,1.12]},
    {id:'c1',asset:'worktop',room:'studio',at:[5.6,0,1.1],yaw:270},
    {id:'s1',asset:'sink',room:'studio',at:[5.6,0,2.1],yaw:270},
    {id:'l1',asset:'light',room:'studio',at:[3,2.7,2.3]},
    {id:'ch1',asset:'dc-chair',room:'studio',at:[3.5,0,2.4],yaw:35},
    {id:'ch2',asset:'dc-chair',room:'studio',at:[3,0,3.7],yaw:180}
  ]
}

export const cottage = {
  version:1,name:'庭院小屋',
  rooms:[
    {id:'living',name:'客廳',use:'living',poly:[[-1,0],[4,0],[4,6],[1,6],[1,4],[-1,4]]},
    {id:'bedroom',name:'臥室',use:'bedroom',poly:[[4,0],[4,3.6],[8,3.6],[8,0]]},
    {id:'bath',name:'浴室',use:'bathroom',poly:[[4,3.6],[8,3.6],[8,6],[4,6]]}
  ],
  openings:[
    {id:'D1',room:'living',edge:2,kind:'door',at:2.1},
    {id:'W1',room:'living',edge:0,kind:'window',at:2.4,width:2.2},
    {id:'D2',room:'bedroom',edge:0,kind:'door',at:2.65,width:.85},
    {id:'W2',room:'bedroom',edge:3,kind:'window',at:1.6,width:1.6},
    {id:'D3',room:'bath',edge:3,kind:'door',at:1.4,width:.75},
    {id:'W3',room:'bath',edge:1,kind:'window',at:1.4,width:1,height:.6,sill:1.5}
  ],
  items:[
    {id:'b1',asset:'bed',room:'bedroom',at:[6.9,0,1.8],yaw:-90},
    {id:'s1',asset:'sink',room:'bath',at:[6.3,0,3.96]},
    {id:'sofa1',asset:'sofa',room:'living',at:[-.46,0,1.7],yaw:90}
  ]
}
