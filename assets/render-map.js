(function(){
const off=typeof document==='undefined'
if(off){self.window=self;importScripts('engine.js')}
function paintCanvas(draw){
  const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(512,512):document.createElement('canvas')
  canvas.width=canvas.height=512
  draw(canvas.getContext('2d'),canvas.width)
  return canvas
}
function makeTexture(T,canvas,repeat){
  const texture=new T.Texture(canvas)
  texture.wrapS=texture.wrapT=1000
  texture.repeat.set(repeat,repeat)
  texture.anisotropy=2
  texture.needsUpdate=true
  return texture
}
function ensureUV(T,geometry,obj){
  if(geometry.attributes.uv||!geometry.attributes.position)return
  const pos=geometry.attributes.position,nrm=geometry.attributes.normal
  const uv=new Float32Array(pos.count*2)
  const point=new T.Vector3(),normal=new T.Vector3()
  for(let i=0;i<pos.count;i++){
    point.fromBufferAttribute(pos,i)
    if(obj)point.applyMatrix4(obj.matrixWorld)
    const x=point.x,y=point.y,z=point.z
    let nx=0,ny=1,nz=0
    if(nrm){
      normal.set(nrm.getX(i),nrm.getY(i),nrm.getZ(i))
      if(obj)normal.transformDirection(obj.matrixWorld)
      nx=Math.abs(normal.x);ny=Math.abs(normal.y);nz=Math.abs(normal.z)
    }
    if(ny>=nx&&ny>=nz){uv[i*2]=x*.42;uv[i*2+1]=z*.42}
    else if(nx>=nz){uv[i*2]=z*.42;uv[i*2+1]=y*.42}
    else{uv[i*2]=x*.42;uv[i*2+1]=y*.42}
  }
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
}
function worldBox(T,obj){
  if(!obj.geometry.boundingBox)obj.geometry.computeBoundingBox()
  const b=obj.geometry.boundingBox
  const box={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],name:obj.material?.name||obj.name}
  for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
    const corner=new T.Vector3(x,y,z).applyMatrix4(obj.matrixWorld)
    box.min[0]=Math.min(box.min[0],corner.x);box.min[1]=Math.min(box.min[1],corner.y);box.min[2]=Math.min(box.min[2],corner.z)
    box.max[0]=Math.max(box.max[0],corner.x);box.max[1]=Math.max(box.max[1],corner.y);box.max[2]=Math.max(box.max[2],corner.z)
  }
  return box
}
function finishLook(T,root){
  const plaster=makeTexture(T,paintCanvas((ctx,s)=>{
    ctx.fillStyle='#f0e7d8'
    ctx.fillRect(0,0,s,s)
    for(let i=0;i<2200;i++){
      ctx.fillStyle=`rgba(118,102,80,${.025+Math.random()*.045})`
      ctx.fillRect(Math.random()*s,Math.random()*s,1+Math.random()*2.4,1+Math.random()*2.4)
    }
    for(let i=0;i<18;i++){
      ctx.fillStyle=`rgba(168,150,124,${.03+Math.random()*.03})`
      ctx.beginPath()
      ctx.ellipse(Math.random()*s,Math.random()*s,18+Math.random()*40,8+Math.random()*18,Math.random()*Math.PI,0,Math.PI*2)
      ctx.fill()
    }
  }),2.4)
  const tile=makeTexture(T,paintCanvas((ctx,s)=>{
    const n=8,g=s/n
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const shade=214+((x*13+y*7)%11)
      ctx.fillStyle=`rgb(${shade},${shade-6},${shade-16})`
      ctx.fillRect(x*g+1.5,y*g+1.5,g-3,g-3)
    }
    ctx.strokeStyle='#c4bbaa'
    ctx.lineWidth=3
    for(let i=0;i<=n;i++){
      ctx.beginPath();ctx.moveTo(i*g,0);ctx.lineTo(i*g,s);ctx.stroke()
      ctx.beginPath();ctx.moveTo(0,i*g);ctx.lineTo(s,i*g);ctx.stroke()
    }
  }),5)
  const wood=makeTexture(T,paintCanvas((ctx,s)=>{
    ctx.fillStyle='#8a5a32'
    ctx.fillRect(0,0,s,s)
    for(let y=0;y<s;y++){
      const wave=Math.sin(y*.11)*8+Math.sin(y*.037)*14
      ctx.fillStyle=`rgba(70,38,16,${.07+((y*17)%13)/90})`
      ctx.fillRect(0,y,s,1)
      ctx.fillStyle='rgba(120,72,36,.08)'
      ctx.fillRect(wave+s*.2,y,2,1)
    }
  }),1.6)
  const ceiling=makeTexture(T,paintCanvas((ctx,s)=>{
    ctx.fillStyle='#f4f1ea'
    ctx.fillRect(0,0,s,s)
    ctx.strokeStyle='#d5d0c6'
    ctx.lineWidth=4
    for(let i=0;i<=4;i++){
      ctx.beginPath();ctx.moveTo(i*s/4,0);ctx.lineTo(i*s/4,s);ctx.stroke()
      ctx.beginPath();ctx.moveTo(0,i*s/4);ctx.lineTo(s,i*s/4);ctx.stroke()
    }
  }),3)
  const maps={
    wall:plaster,plaster:plaster,lime:plaster,trim:plaster,LightWhite:plaster,cream:plaster,
    marble:tile,marbleB:tile,marbleC:tile,grey:tile,porcelain:tile,
    DarkWood:wood,woodend:wood,caramel:wood,cork:wood
  }
  const metals=new Set(['steel','silver','ash','alu','metal'])
  const skipFill=new Set(['glass','frost','blind','day','snowL','snowR','slats','slats2','smoke','print','logo','paper'])
  root.updateMatrixWorld(true)
  root.traverse(obj=>{
    if(!obj.isMesh||!obj.material)return
    const mat=obj.material
    const box=worldBox(T,obj)
    const size=box.max.map((v,i)=>v-box.min[i])
    if(maps[mat.name]&&!mat.map){
      ensureUV(T,obj.geometry,obj)
      mat.map=maps[mat.name]
      mat.needsUpdate=true
    }else if(!mat.map&&size[1]<.22&&Math.max(size[0],size[2])>3.2&&(mat.name==='plain'||mat.name==='white')){
      ensureUV(T,obj.geometry,obj)
      mat.map=ceiling
      mat.needsUpdate=true
    }
    if(metals.has(mat.name)){mat.metalness=.62;mat.roughness=.34}
    else if(mat.name==='wall'||mat.name==='plaster'||mat.name==='lime')mat.roughness=.84
    else if(mat.map)mat.roughness=Math.min(mat.roughness??.58,.5)
  })
  const groups={1:new T.Scene(),2:new T.Scene()}
  groups[1].name='L1_Fillers'
  groups[2].name='L2_Fillers'
  const walls=[]
  root.traverse(obj=>{
    if(!obj.isMesh||!obj.material||obj.material.transparent)return
    if(skipFill.has(obj.material.name))return
    const part=obj.parent?.name||obj.name||''
    const floor=part.startsWith('L2')||part.startsWith('LC2')?2:part.startsWith('L1')||part.startsWith('LC1')||part.startsWith('LS')?1:0
    if(!floor)return
    const box=worldBox(T,obj)
    const size=box.max.map((v,i)=>v-box.min[i])
    if(size[1]<1.1||Math.min(size[0],size[2])>.3||Math.max(size[0],size[2])<.35)return
    walls.push({...box,floor,part})
  })
  const wall=new T.MeshStandardMaterial({color:0xe8dfd0,roughness:.84,map:plaster})
  for(let i=0;i<walls.length;i++)for(let j=i+1;j<walls.length;j++){
    const a=walls[i],b=walls[j]
    if(a.floor!==b.floor)continue
    for(const axis of [0,2]){
      const gap=a.max[axis]<b.min[axis]?b.min[axis]-a.max[axis]:b.max[axis]<a.min[axis]?a.min[axis]-b.max[axis]:0
      if(gap<.008||gap>.12)continue
      const other=axis===0?2:0
      const lo=Math.max(a.min[other],b.min[other]),hi=Math.min(a.max[other],b.max[other])
      if(hi-lo<.18)continue
      const y0=Math.max(a.min[1],b.min[1]),y1=Math.min(a.max[1],b.max[1])
      if(y1-y0<.8)continue
      const size=[.06,y1-y0,.06]
      size[axis]=gap+.016
      size[other]=hi-lo
      const mesh=new T.Mesh(new T.BoxGeometry(...size),wall)
      const pos=[0,(y0+y1)/2,0]
      pos[axis]=a.max[axis]<b.min[axis]?(a.max[axis]+b.min[axis])/2:(b.max[axis]+a.min[axis])/2
      pos[other]=(lo+hi)/2
      mesh.position.set(...pos)
      mesh.castShadow=mesh.receiveShadow=true
      groups[a.floor].add(mesh)
    }
  }
  return [groups[1],groups[2]]
}

async function createRenderer(surface,url,mobile){
  const T=self.Lyceum3D
  const renderer = new T.Renderer({canvas:surface,alpha:true,antialias:true,powerPreference:'high-performance'})
  const canvas = renderer.domElement
  const scene = new T.Scene()
  const camera = new T.Camera(35,1,.15,250)
  const smallGPU=mobile
  renderer.toneMapping=T.tone
  Object.assign(renderer.shadowMap,{enabled:true,type:T.shadowType,autoUpdate:false})
  const sky = new T.Hemisphere(0xfffaf4,0xe2e7ef,2.1)
  const sun = new T.Sun(0xfff4e4,2.13)
  sun.position.set(-11,24,17)
  sun.target.position.set(1,0,6)
  sun.castShadow=true
  const size = smallGPU?768:1024
  sun.shadow.mapSize.set(size,size)
  Object.assign(sun.shadow.camera,{left:-22,right:22,bottom:-20,top:20,near:.05,far:68})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=.023
  sun.shadow.bias=-.00015
  scene.add(sky,sun,sun.target)
  const response=await fetch(url)
  if(!response.ok) throw Error(`GLB: ${response.status}`)
  const data=await new T.Loader().parseAsync(await response.arrayBuffer(),'')
  scene.add(data.scene)
  data.scene.traverse(obj=>{
    if(!obj.isMesh) return
    obj.receiveShadow=obj.castShadow=!obj.material.transparent
    if(obj.material.map) obj.material.map.anisotropy=2
    if(obj.material.transparent) Object.assign(obj.material,{depthWrite:false,side:T.front})
    else obj.material.side=T.both
    if(!obj.geometry.boundingBox) obj.geometry.computeBoundingBox()
  })
  data.scene.add(...finishLook(T,data.scene))
  function shown(obj){
    while(obj){
      if(!obj.visible)return false
      obj=obj.parent
    }
    return true
  }
  const pool=Array.from({length:5},()=>new T.Vector3())
  function hitTriangle(orig,dir,a,b,c){
    const ab=pool[0].subVectors(b,a),ac=pool[1].subVectors(c,a),p=pool[2].crossVectors(dir,ac)
    const det=ab.dot(p)
    if(Math.abs(det)<1e-8)return null
    const inv=1/det,tv=pool[3].subVectors(orig,a),u=tv.dot(p)*inv
    if(u<0||u>1)return null
    const q=pool[4].crossVectors(tv,ab),v=dir.dot(q)*inv
    if(v<0||u+v>1)return null
    const t=ac.dot(q)*inv
    return t>0?t:null
  }
  function hitBox(orig,dir,min,max){
    let tmin=0,tmax=Infinity
    for(const axis of ['x','y','z']){
      const o=orig[axis],d=dir[axis]
      if(Math.abs(d)<1e-8){
        if(o<min[axis]||o>max[axis])return false
        continue
      }
      let t1=(min[axis]-o)/d,t2=(max[axis]-o)/d
      if(t1>t2){const swap=t1;t1=t2;t2=swap}
      tmin=Math.max(tmin,t1)
      tmax=Math.min(tmax,t2)
      if(tmin>tmax)return false
    }
    return true
  }
  function worldBox(obj,min,max,corner){
    const box=obj.geometry.boundingBox
    min.set(Infinity,Infinity,Infinity)
    max.set(-Infinity,-Infinity,-Infinity)
    for(const x of [box.min.x,box.max.x])
      for(const y of [box.min.y,box.max.y])
        for(const z of [box.min.z,box.max.z]){
          corner.set(x,y,z).applyMatrix4(obj.matrixWorld)
          min.min(corner)
          max.max(corner)
        }
  }
  function clipped(point){
    return renderer.clippingPlanes.some(plane=>plane.distanceToPoint(point)<0)
  }
  function pick(clientX,clientY){
    const rect={width:1,height:1,left:0,top:0}
    if(!rect.width||!rect.height)return null
    camera.updateMatrixWorld()
    data.scene.updateMatrixWorld(true)
    const ndc=new T.Vector3(((clientX-rect.left)/rect.width)*2-1,-((clientY-rect.top)/rect.height)*2+1,0.5)
    ndc.unproject(camera)
    const origin=camera.getWorldPosition(new T.Vector3())
    const dir=ndc.sub(origin).normalize()
    const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
    const min=new T.Vector3(),max=new T.Vector3(),corner=new T.Vector3()
    let best=null
    data.scene.traverse(obj=>{
      if(!obj.isMesh||!shown(obj)||!obj.geometry?.attributes?.position||!obj.geometry.boundingBox)return
      worldBox(obj,min,max,corner)
      if(!hitBox(origin,dir,min,max))return
      const pos=obj.geometry.attributes.position
      const index=obj.geometry.getIndex()
      const count=index?index.count:pos.count
      for(let i=0;i<count;i+=3){
        const ia=index?index.getX(i):i,ib=index?index.getX(i+1):i+1,ic=index?index.getX(i+2):i+2
        a.fromBufferAttribute(pos,ia).applyMatrix4(obj.matrixWorld)
        b.fromBufferAttribute(pos,ib).applyMatrix4(obj.matrixWorld)
        c.fromBufferAttribute(pos,ic).applyMatrix4(obj.matrixWorld)
        const t=hitTriangle(origin,dir,a,b,c)
        if(t==null||(best&&t>=best.distance))continue
        const point=origin.clone().addScaledVector(dir,t)
        if(clipped(point))continue
        best={distance:t,point}
      }
    })
    return best
  }

  const parts=data.scene.children
  const rest=parts.map(node=>[node.name,node.position.toArray(),node.scale.toArray()])
  let first=true
  function render(frame){
    const {w,h,position,rotation,projection,transforms,planes,inside,shadow}=frame
    if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
    camera.position.fromArray(position)
    camera.quaternion.fromArray(rotation)
    camera.projectionMatrix.fromArray(projection)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    parts.forEach((node,i)=>{
      node.position.fromArray(transforms,i*7)
      node.scale.fromArray(transforms,i*7+3)
      node.visible=!!transforms[i*7+6]
    })
    renderer.clippingPlanes=planes.map(([v,c])=>new T.Plane(new T.Vector3(...v),c))
    sky.intensity=inside?2.95:2.1
    sun.intensity=inside?.62:2.13
    renderer.toneMappingExposure=inside?1.06:1.04
    renderer.shadowMap.needsUpdate=first||shadow
    first=false
    renderer.render(scene,camera)
    return canvas
  }
  return {rest,render,pick}
}
if(!off){window.createMapRenderer=createRenderer;return}
let driver
self.onmessage=async({data:m})=>{
  try{
    if(m.type==='init'){
      driver=await createRenderer(new OffscreenCanvas(1,1),m.url,m.mobile)
      self.postMessage({rest:driver.rest})
    }else if(m.type==='pick'){
      const hit=driver.pick(m.x,m.y)
      self.postMessage({request:m.request,point:hit?.point.toArray()})
    }else{
      const bitmap=driver.render(m).transferToImageBitmap()
      self.postMessage({bitmap},[bitmap])
    }
  }catch(e){self.postMessage({error:String(e)})}
}
})()
