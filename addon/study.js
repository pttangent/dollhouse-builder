import {
  Box3,BoxGeometry,Color,DirectionalLight,Group,Mesh,MeshLambertMaterial,
  PlaneGeometry,PointLight,Scene,Vector3
} from 'three'

export const resolution=[5,3,4]
export const bounds=new Box3(new Vector3(-2.5,0,-2),new Vector3(2.5,3,2))
export const hours=[7,12,18,22]

export function study() {
  const scene=new Scene(),group=new Group()
  const sun=new DirectionalLight(),point=new PointLight(0xffb765)
  function shape(g,hex,x,y,z,rx=0,ry=0) {
    const mesh=new Mesh(g,new MeshLambertMaterial({color:hex}))
    mesh.position.set(x,y,z)
    mesh.rotation.set(rx,ry,0)
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
    return mesh
  }
  const base=shape(new PlaneGeometry(5,4),0xeadfcb,0,0,0,-Math.PI/2)
  shape(new PlaneGeometry(5,3),0xf5e6ce,0,1.5,-2)
  shape(new PlaneGeometry(4,3),0x428f90,-2.5,1.5,0,0,Math.PI/2)
  shape(new BoxGeometry(1.25,.65,1.15),0xb8462e,-1.15,.325,-.7,0,-.15)
  shape(new BoxGeometry(.65,1.2,.66),0xf6b456,-1.14,1.25,-.73,0,.23)
  shape(new BoxGeometry(.82,1.65,.8),0x436880,.93,.825,-.85,0,.32)
  shape(new BoxGeometry(1.25,.27,.75),0xe27b51,.2,.135,.65,0,.24)
  sun.castShadow=point.castShadow=true
  sun.shadow.mapSize.set(512,512)
  Object.assign(sun.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:.1,far:20})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=.012
  point.shadow.mapSize.set(256,256)
  point.shadow.normalBias=.012
  point.position.set(-.1,1.85,.22)
  scene.add(group,sun,point)
  scene.updateMatrixWorld()
  function setHour(hour,lamp=hour===22) {
    const [x,y,z,strength,rgb,level]={
      7:[4,2,1,3.5,0xffc799,.65],
      12:[1,5,2,3.2,0xfff5e7,1.05],
      18:[-3,2,4,3.8,0xff995b,.38],
      22:[0,1,0,0,0xffffff,.055]
    }[hour]
    sun.position.set(x,y,z).setLength(8)
    sun.intensity=strength
    sun.color.setHex(rgb)
    point.intensity=lamp?5:0
    scene.updateMatrixWorld()
    return {sun,sky:{horizon:new Color(0xfff7ee),zenith:new Color(0x97c4ff),strength:level}}
  }
  return {scene,group,base,sun,point,setHour}
}
