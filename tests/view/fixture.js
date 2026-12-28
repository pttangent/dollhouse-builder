// A tiny, local model for exercising the catalogue before the assets are installed.
export const plan={name:'午后',rooms:[{id:'a',name:'起居室',poly:[[0,0],[5,0],[5,4],[0,4]]},{id:'b',name:'卧室',poly:[[5,0],[8,0],[8,4],[5,4]]}],
  openings:[{room:'a',edge:3,at:2,width:2.8,height:1.9,sill:.45,kind:'window'},{room:'a',edge:1,at:2},{kind:'window',room:'b',edge:0,at:1.5}],
  items:[{asset:'test',at:[2,0,2]},{asset:'test',at:[3,0,2]}]}
export const catalogue={categories:[{id:'objects',zh:'摆件',en:'Objects'}],items:[
  {id:'test',zh:'模型',en:'Model',category:'objects',size:[.4,.6,.4],mount:'floor',licence:'CC0',source:'Fixture',glb:'test.gltf'}
]}
export const finishes={finishes:[{id:'wall',color:'#eee0cc',for:['wall']},{id:'floor',color:'#b48b62',for:['floor']},
  {id:'ground',color:'#d2ccc0'},{id:'oak',color:'#976343'}]}
export function model() {
  const v=new Float32Array([-.2,0,-.2,0,.6,0,.2,0,-.2,.2,0,-.2,0,.6,0,0,0,.2,0,0,.2,0,.6,0,-.2,0,-.2])
  return {asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}],
    materials:[{doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.7,.25,.12,1],metallicFactor:0}}],
    buffers:[{uri:'data:application/octet-stream;base64,'+Buffer.from(v.buffer).toString('base64'),byteLength:v.byteLength}],
    bufferViews:[{buffer:0,byteLength:v.byteLength}],accessors:[{bufferView:0,type:'VEC3',componentType:5126,count:9,min:[-.2,0,-.2],max:[.2,.6,.2]}]}
}
