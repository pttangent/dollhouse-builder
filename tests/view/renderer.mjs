// Only the GPU boundary is simulated. Keep real cameras, matrices, culling and materials.
export * from '../../web/vendor/three.module.js'
export class WebGLRenderer {
  constructor({canvas}) {
    this.domElement=canvas
    this.shadowMap={}
    this.capabilities={getMaxAnisotropy:()=>8,maxTextureSize:8192}
    this.extensions={has:()=>true}
    this.frames=[]
    globalThis.renderer=this
  }
  setDrawingBufferSize(w,h) {this.domElement.width=w;this.domElement.height=h}
  getDrawingBufferSize(v) {return v.set(this.domElement.width,this.domElement.height)}
  setScissor(...v){this.scissor=v}
  setScissorTest(v){this.test=v}
  setRenderTarget(t) {this.target=t}
  getRenderTarget(){return this.target}
  getClearColor(c){return c}
  getClearAlpha(){return 1}
  setClearColor(){}
  clear(){}
  render(scene,camera) {
    scene.updateMatrixWorld()
    this.frames.push({scene,camera,scissor:this.test?this.scissor:null,width:this.domElement.width,shadow:this.shadowMap.needsUpdate})
  }
}
export class PMREMGenerator {
  fromScene(){return {texture:null}}
  dispose(){}
}
