// Geometry, cameras and gallery from the supplied Lyceum7 reconstruction.
const gallery = [1,6,5,9,10]
let walkIndex=1
let galleryIndex=1
let walkToken=0
let galleryToken=0
let walkSwiped=false
const walk=$('#walk')
const photoReady=new Map()
function roomTitle(id){return rooms[id-1]?.[0]||'Лицей'}
function photoSrc(id){return `assets/render-${id}.jpg`}
function ensurePhoto(id){
  if(!photoReady.has(id)){
    photoReady.set(id,new Promise(resolve=>{
      const image=new Image()
      image.decoding='async'
      const done=()=>resolve()
      image.onload=done
      image.onerror=done
      image.src=photoSrc(id)
      if(image.complete)done()
    }))
  }
  return photoReady.get(id)
}
gallery.forEach(ensurePhoto)
async function changeView(offset){
  walkIndex=(walkIndex+offset+gallery.length)%gallery.length
  const id=gallery[walkIndex]
  const token=++walkToken
  walk.querySelector('b').textContent=roomTitle(id)
  await ensurePhoto(id)
  if(token!==walkToken)return
  const img=walk.querySelector('img')
  if(!img)return
  const src=photoSrc(id)
  if(img.getAttribute('src')===src)return
  img.getAnimations().forEach(animation=>animation.cancel())
  if(reducedMotion.matches){
    img.style.opacity=''
    img.src=src
    return
  }
  const hide=img.animate([{opacity:1},{opacity:0}],{duration:140,easing:'ease',fill:'forwards'})
  await hide.finished.catch(()=>{})
  if(token!==walkToken){hide.cancel();img.style.opacity='';return}
  img.src=src
  await img.decode().catch(()=>{})
  if(token!==walkToken){hide.cancel();img.style.opacity='';return}
  hide.cancel()
  const show=img.animate([{opacity:0,scale:1.02},{opacity:1,scale:1}],{duration:520,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'})
  await show.finished.catch(()=>{})
  if(token===walkToken){show.cancel();img.style.opacity=''}
}
for(const button of walk.querySelectorAll('[data-move]')){
  button.type='button'
  button.innerHTML=icon(button.dataset.move==='1'?'arrow':'back',20)
  button.onclick=()=>changeView(+button.dataset.move)
}
let walkStart=null
walk.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.target.closest('button')){walkStart=null;return}
  walkStart={x:e.clientX,y:e.clientY}
})
walk.addEventListener('pointerup',e=>{
  if(!walkStart)return
  const dx=e.clientX-walkStart.x,dy=e.clientY-walkStart.y
  walkStart=null
  if(Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy)*1.4){
    walkSwiped=true
    changeView(dx<0?1:-1)
  }
})
walk.addEventListener('pointercancel',()=>{walkStart=null})
walk.addEventListener('click',e=>{
  if(walkSwiped){walkSwiped=false;return}
  if(e.target.closest('#walk-gallery,img'))showGallery(walkIndex)
})
function bindGalleryImage(image){
  let start
  image.onpointerdown=e=>{
    if(!e.isPrimary){start=null;return}
    start={x:e.clientX,y:e.clientY}
    image.setPointerCapture(e.pointerId)
  }
  image.onpointerup=e=>{
    if(!start)return
    const dx=e.clientX-start.x,dy=e.clientY-start.y
    start=null
    if(Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy)*1.4)showGallery(galleryIndex+(dx>0?-1:1))
  }
  image.onpointercancel=()=>{start=null}
}
function bindGalleryControls(){
  const prev=$('#prev'),next=$('#next')
  if(!prev||!next)return
  prev.type='button'
  next.type='button'
  prev.onclick=()=>showGallery(galleryIndex-1)
  next.onclick=()=>showGallery(galleryIndex+1)
}
async function showGallery(index) {
  galleryIndex=(index+gallery.length)%gallery.length
  const id = gallery[galleryIndex]
  const title=`Галерея ЛИ7 · ${galleryIndex+1} / ${gallery.length}`
  const current=$('#gallery-image')
  if(modal.open&&current&&$('#sheet-title')?.textContent.startsWith('Галерея')){
    const token=++galleryToken
    $('#sheet-title').textContent=title
    current.parentElement.querySelector('.gallery-controls b').textContent=roomTitle(id)
    bindGalleryControls()
    await ensurePhoto(id)
    if(token!==galleryToken)return
    const prevId=Number(current.src.match(/render-(\d+)/)?.[1])||id
    current.getAnimations().forEach(animation=>animation.cancel())
    current.style.opacity=''
    if(reducedMotion.matches||!window.glide){
      current.src=photoSrc(id)
      current.alt=roomTitle(id)
      return
    }
    current.src=photoSrc(id)
    current.alt=roomTitle(id)
    await current.decode().catch(()=>{})
    if(token!==galleryToken)return
    const direction=id>prevId?1:-1
    window.glide(current,{transform:['translateX('+direction*55+'px) scale(.96)','none']},.49,.045)
    return
  }
  sheet(title,`
    <img id="gallery-image" src="${photoSrc(id)}" alt="${roomTitle(id)}">
    <div class="gallery-controls"><button id="prev" aria-label="Назад">${icon('back')}</button>
    <b>${roomTitle(id)}</b><button id="next" aria-label="Далее">${icon('arrow')}</button></div>`)
  bindGalleryControls()
  bindGalleryImage($('#gallery-image'))
}
$('#photos').onclick = ()=>{
  ink($('#photos'))
  showGallery(Math.max(0,gallery.indexOf(+$('#view').value)))
}
$('#help').onclick = ()=>{
  ink($('#help'))
  sheet('О карте лицея',`<p>Лицей-интернат №7, Казань. На карте лестница, коридор, вестибюль, столовая, раздача, холлы, классы и шкафчики. Масштаб и положение комнат приблизительные.</p>
  <p>Поверните модель одним пальцем. Двумя пальцами можно перемещать и приближать ее. Выберите этаж сверху или помещение внизу.</p>
  <p>Чтобы сообщить о поломке, нажмите кнопку с булавкой и коротко коснитесь нужного места на модели. Затем заполните обращение.</p>
  <p>Внутри помещения проведите по экрану для осмотра, перемещайтесь стрелками или WASD. На клавиатуре Q и E меняют высоту. Кнопка со стрелкой по кругу вернет общий вид.</p>`)
}
rooms.forEach(([label],i)=>$('#view').add(new Option(label,i+1)))
$('#view').disabled=true
updateChoices($('.tour'))

function paintCanvas(draw){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  draw(canvas.getContext('2d'),canvas.width)
  return canvas
}
function makeTexture(T,canvas,repeat){
  const texture=new T.Texture(canvas)
  texture.wrapS=texture.wrapT=1000
  texture.repeat.set(repeat,repeat)
  texture.anisotropy=8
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
    if(obj)obj.localToWorld(point)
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
    const corner=obj.localToWorld(new T.Vector3(x,y,z))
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
let pendingLocation
function queueLocation(event){ pendingLocation=event.detail }
window.addEventListener('locate',queueLocation)
async function startModel(){
  const T = window.Lyceum3D
  const parent = $('#scene')
  const renderer = new T.Renderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
  const canvas = renderer.domElement
  const scene = new T.Scene()
  const camera = new T.Camera(35,1,.15,250)
  const orbit = new T.Orbit(camera,canvas)
  const keys = new Set()
  const coord = (x,y,z)=>new T.Vector3(x,z,-y)
  const smallGPU = navigator.maxTouchPoints>0 || matchMedia('(max-width:760px), (pointer:coarse)').matches
  renderer.setPixelRatio(Math.min(devicePixelRatio,smallGPU?1.45:1.8))
  renderer.toneMapping=T.tone
  Object.assign(renderer.shadowMap,{enabled:true,type:T.shadowType,autoUpdate:false})
  Object.assign(orbit,{minDistance:.5,maxDistance:150,maxPolarAngle:Math.PI*.499,
    rotateSpeed:smallGPU ? .72 : .88,panSpeed:.85,enableDamping:!reducedMotion.matches,dampingFactor:.08})
  await new Promise(resolve=>setTimeout(resolve,0))
  const env = new T.Environment(renderer)
  const room = new T.Room()
  scene.environment=env.fromScene(room,.025).texture
  room.dispose()
  env.dispose()
  await new Promise(resolve=>requestAnimationFrame(resolve))
  const sky = new T.Hemisphere(0xfffaf4,0xe2e7ef,1.6)
  const sun = new T.Sun(0xfff4e4,2.13)
  sun.position.set(-11,24,17)
  sun.target.position.set(1,0,6)
  sun.castShadow=true
  const size = smallGPU?1024:2048
  sun.shadow.mapSize.set(size,size)
  Object.assign(sun.shadow.camera,{left:-22,right:22,bottom:-20,top:20,near:.05,far:68})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=.023
  sun.shadow.bias=-.00015
  scene.add(sky,sun,sun.target)
  const response=await fetch('assets/lyceum.glb')
  if(!response.ok) throw Error(`GLB: ${response.status}`)
  const data=await new T.Loader().parseAsync(await response.arrayBuffer(),'')
  scene.add(data.scene)
  await new Promise(resolve=>requestAnimationFrame(resolve))
  data.scene.traverse(obj=>{
    if(!obj.isMesh) return
    obj.receiveShadow=obj.castShadow=!obj.material.transparent
    if(obj.material.map) obj.material.map.anisotropy=smallGPU?1:8
    if(obj.material.transparent) Object.assign(obj.material,{depthWrite:false,side:T.front})
    else obj.material.side=T.both
    if(!obj.geometry.boundingBox) obj.geometry.computeBoundingBox()
  })
  await new Promise(resolve=>requestAnimationFrame(resolve))
  data.scene.add(...finishLook(T,data.scene))
  parent.append(canvas)
  const parts=data.scene.children.map(node=>({node,layer:node.name.split('_')[0].slice(1),pos:node.position.clone(),scale:node.scale.clone()}))
  let split=false,amount=0,motion=null,prior=null
  const pose=[0,1,2].map(()=>({lift:0,span:1,height:1}))
  function goalPose(n){
    if(marking)return {lift:0,span:1,height:1}
    if(inside)return {lift:0,span:1,height:1}
    if(split)return {lift:(n===1?-1:1)*6.8,span:1,height:1}
    if(floor&&floor!==n)return {lift:(n-floor)*23,span:.001,height:.07}
    return {lift:0,span:1,height:floor&&flat?.07:1}
  }
  function transformPoint(v,n){
    const p=pose[n]
    if(!p)return v
    const base=n===1?0:3.24
    return v.set(2+(v.x-2)*p.span,base+(v.y-base)*p.height+p.lift,6+(v.z-6)*p.span)
  }
  const labels=[1,2].map(n=>{
    const button=document.createElement('button')
    button.className='floor-tag'
    button.textContent=n+' этаж'
    button.hidden=true
    button.onclick=()=>choose(n)
    parent.append(button)
    return button
  })
  function arrange(){
    for(const {node,layer,pos,scale} of parts){
      const n=Number(layer)
      if(n===1||n===2){
        const p=pose[n]
        node.position.copy(transformPoint(pos.clone(),n))
        node.scale.set(scale.x*p.span,scale.y*p.height,scale.z*p.span)
        node.visible=p.span>.01
      }else if(layer==='S'){
        const k=Math.max(.001,1-amount*2)
        node.visible=k>.01
        node.scale.copy(scale).multiplyScalar(k)
        node.position.copy(pos);node.position.y+=Math.min(.5,amount)*14
      }else node.visible=inside&&(!transition||camera.position.y<6.45&&camera.position.y<(floor===1?3.14:6.45))
    }
    dirty=true
  }
  function separate(){
    const goal=!inside&&!marking&&(split||floor&&flat)?1:0
    const from=pose.map(p=>({...p})),to=pose.map((_,n)=>goalPose(n))
    if(reducedMotion.matches||marking){
      for(const n of [1,2])Object.assign(pose[n],to[n])
      amount=goal;motion=null
    }else if([1,2].some(n=>Object.keys(to[n]).some(k=>from[n][k]!==to[n][k]))||amount!==goal){
      motion={time:performance.now(),a:amount,goal,from,to}
    }else motion=null
    arrange()
  }
  function remember(){
    if(!inside&&!split&&!floor&&!flat)prior={target:orbit.target.clone(),position:camera.position.clone()}
  }
  function choose(n){
    if(n)remember()
    split=false;floor=n;cut=false;flat=!!n
    setMarking(false);overview()
  }
  function toggleSplit(){
    remember()
    split=!split;floor=0;flat=cut=false
    setMarking(false);overview()
  }
  function allFloors(){
    if(inside||floor){floor=0;split=true;flat=cut=false;setMarking(false);overview()}
    else toggleSplit()
  }
  let flat=false,cut=false,inside=false,dirty=true,transition=null,look=null
  let yaw=0,pitch=0,spinX=0,spinY=0,coasting=false
  let marking=false,draft=null,markTap=null
  const pinIcon=icon('pin',16)
  function shown(obj){
    while(obj){
      if(!obj.visible)return false
      obj=obj.parent
    }
    return true
  }
  function hitTriangle(orig,dir,a,b,c){
    const ab=b.clone().sub(a),ac=c.clone().sub(a),p=dir.clone().cross(ac)
    const det=ab.dot(p)
    if(Math.abs(det)<1e-8)return null
    const inv=1/det,tv=orig.clone().sub(a),u=tv.dot(p)*inv
    if(u<0||u>1)return null
    const q=tv.cross(ab),v=dir.dot(q)*inv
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
    const rect=canvas.getBoundingClientRect()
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
  function nearestRoom(point){
    let best=1,dist=Infinity
    points.forEach((item,i)=>{
      if(floor&&roomFloor(i+1)!==floor)return
      const d=item.distanceTo(point)
      if(d<dist){dist=d;best=i+1}
    })
    return best
  }
  function setMarking(on){
    if(on&&(split||flat)){split=flat=false;overview()}
    marking=!!on&&role<2
    draft=marking?draft:null
    parent.classList.toggle('marking',marking)
    $('#mark').setAttribute('aria-pressed',marking)
    dirty=true
  }
  function placeMark(clientX,clientY){
    if(modal.open||choices.open)return
    let hit
    try{hit=pick(clientX,clientY)}
    catch(error){
      console.error(error)
      return toast('Не удалось отметить место на карте лицея')
    }
    if(!hit)return toast('Коснитесь самой модели интерната')
    const room=inside?activeRoom:nearestRoom(hit.point)
    draft={x:+hit.point.x.toFixed(3),y:+hit.point.y.toFixed(3),z:+hit.point.z.toFixed(3),room}
    dirty=true
    create('',room,draft)
  }
  $('#mark').onclick=()=>setMarking(!marking)
  window.addEventListener('tickets-changed',()=>{
    if(!user||role>1)setMarking(false)
    if(!modal.open)draft=null
    dirty=true
  })
  function turn(dx,dy){
    yaw-=dx*.004
    pitch=Math.max(-1.54,Math.min(1.54,pitch-dy*.004))
    camera.rotation.set(pitch,yaw,0,'YXZ')
    dirty=true
  }
  const overlay=$('#markers')
  const note=document.createElement('div')
  note.className='model-note'
  parent.append(note)
  const points=rooms.map(([,position,target],i)=>{
    const point=coord(...position).lerp(coord(...target),.42)
    point.y=(roomFloor(i+1)-1)*3.3+1.45
    return point
  })
  const pins=new Map()
  const destinations=[
    [5,'Столовая',-3.5,-11],[4,'Холл',8,1],[3,'Коридор',0,-1],
    [8,'Ноутбуки',-3.6,-12],[9,'Класс ПК',3.3,-12],[10,'Шкафчики',-6.5,2]
  ].map(([id,title,x,z])=>{
    const button=document.createElement('button')
    button.className='room-tag';button.textContent=title
    button.hidden=true;button.setAttribute('aria-label',rooms[id-1][0])
    button.onclick=()=>visit(id)
    parent.append(button)
    return {button,id,point:coord(x,z,roomFloor(id)===1?.4:3.64)}
  })
  function positionPins(){
    const occupied=[]
    for(const {button,id,point} of destinations){
      const on=floor===roomFloor(id)&&flat&&!inside&&!marking&&pose[floor].height<.24
      button.hidden=!on
      if(!on)continue
      const p=transformPoint(point.clone(),floor).project(camera)
      const x=(p.x+1)*parent.clientWidth/2,y=(1-p.y)*parent.clientHeight/2
      button.hidden=Math.abs(p.z)>1||x<35||x>parent.clientWidth-65||y<110||y>parent.clientHeight-130||occupied.some(r=>Math.abs(x-r.x)<76&&Math.abs(y-r.y)<28)
      if(!button.hidden){
        occupied.push({x,y});button.style.left=x+'px';button.style.top=y+'px'
      }
    }
    labels.forEach((button,i)=>{
      button.hidden=!split
      if(split){
        const p=transformPoint(coord(i?0:3,-5,1.45+i*3.3),i+1).project(camera)
        button.style.opacity=String(Math.min(1,amount*2))
        button.style.left=Math.max(15,Math.min(85,(1+p.x)*50))+'%'
        button.style.top=Math.max(23,Math.min(73,(1-p.y)*50))+'%'
      }
    })
    const clusters=[]
    const width=parent.clientWidth,height=parent.clientHeight
    if(user&&!split)for(const item of tickets){
      if(item.state>=2||(floor&&floor!==item.floor))continue
      const point=item.mx!=null?new T.Vector3(item.mx,item.my,item.mz):item.room?points[item.room-1]:null
      if(!point)continue
      if(inside&&item.mx==null&&item.room!==activeRoom)continue
      const p=transformPoint(point.clone(),item.floor||1).project(camera)
      if(Math.abs(p.z)>1)continue
      const x=(1+p.x)*width/2,y=(1-p.y)*height/2
      if(x<18||x>width-18||y<36||y>height)continue
      let cluster=clusters.find(c=>Math.hypot(c.x-x,c.y-y)<40)
      if(!cluster){
        cluster={x,y,items:[]}
        clusters.push(cluster)
      }
      cluster.items.push(item)
    }
    if(draft){
      const p=new T.Vector3(draft.x,draft.y,draft.z).project(camera)
      if(Math.abs(p.z)<=1)clusters.push({x:(1+p.x)*width/2,y:(1-p.y)*height/2,items:[],draft:true})
    }
    const seen=new Set()
    clusters.forEach(cluster=>{
      const {x,y,items}=cluster
      const key=cluster.draft?'draft':items.map(item=>item.id).sort((a,b)=>a-b).join(',')
      seen.add(key)
      if(!pins.has(key)){
        const pin=document.createElement('button')
        overlay.append(pin)
        pins.set(key,pin)
      }
      const pin=pins.get(key)
      pin.items=items
      pin.style.left=x+'px'
      pin.style.top=y+'px'
      if(cluster.draft){
        pin.className='draft'
        pin.innerHTML=pinIcon
        pin.title='Новая отметка поломки'
        pin.setAttribute('aria-label','Новая отметка поломки')
        pin.onclick=()=>create('',draft.room,draft)
        return
      }
      pin.onclick=()=>sheet('Поломки на карте лицея',rows(pin.items))
      pin.className=items.every(t=>t.state===1)?'working':''
      pin.title=[...new Set(items.map(t=>t.room?rooms[t.room-1][0]:t.place))].join(', ')
      pin.setAttribute('aria-label',`${pin.title}. Заявок: ${items.length}`)
      if(pin.textContent!==String(items.length))pin.textContent=items.length
    })
    for(const [key,pin] of pins){
      if(seen.has(key))continue
      pin.remove()
      pins.delete(key)
    }
  }
  window.addEventListener('tickets-changed',()=>{dirty=true})
  function refresh(){
    updateChoices($('.tour'))
    if(marking&&(!user||role>1))setMarking(false)
    note.textContent=marking?'Отметка поломки: коснитесь места на карте':inside?rooms[activeRoom-1][0]:''
    $('#mark').hidden=!user||role>1
    parent.classList.toggle('interior',inside)
    $('#fly').hidden=!inside
    $('#cut').setAttribute('aria-pressed',cut)
    $('#top').setAttribute('aria-pressed',flat)
    $('#top span').textContent=flat?'3D':'2D'
    $('#floors').style.setProperty('--slot',floor)
    document.querySelectorAll('[data-level]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.level===floor))
    orbit.enabled=!inside
    separate()
    if(floor&&!inside&&!marking)note.textContent='Нажмите на помещение для входа'
    if(split)note.textContent='Выберите этаж'
    else if(!inside&&!floor&&!marking)note.textContent='Нажмите на здание, чтобы раскрыть этажи'
    note.hidden=!note.textContent
    const planes=[]
    if(!inside){
      if(floor===2)planes.push(new T.Plane(new T.Vector3(0,1,0),-3.14))
      if(cut||floor===1)planes.push(new T.Plane(new T.Vector3(0,-1,0),cut?(floor===1?1.23:4.53):3.10))
    }
    renderer.clippingPlanes=planes
    scene.environmentIntensity=inside ? .6 : .38
    sky.intensity=inside?2.45:1.6
    sun.intensity=inside?.47:2.13
    renderer.toneMappingExposure=inside?.98:1.04
    renderer.shadowMap.needsUpdate=dirty=true
  }
  function fitOverview(){
    const saved=pose.map(item=>({...item})),savedAmount=amount
    const goal=!marking&&(split||floor&&flat)?1:0
    for(const n of [1,2])Object.assign(pose[n],goalPose(n))
    amount=goal
    arrange()
    const min=new T.Vector3(Infinity,Infinity,Infinity)
    const max=new T.Vector3(-Infinity,-Infinity,-Infinity)
    const boxMin=new T.Vector3(),boxMax=new T.Vector3(),corner=new T.Vector3()
    scene.updateMatrixWorld(true)
    scene.traverse(obj=>{
      if(!obj.isMesh||!shown(obj))return
      if(!obj.geometry.boundingBox)obj.geometry.computeBoundingBox()
      worldBox(obj,boxMin,boxMax,corner)
      min.min(boxMin);max.max(boxMax)
    })
    if(Number.isFinite(min.x)){
      const limitX=parent.clientWidth<660?.74:.78,limitY=parent.clientWidth<660?.56:.66
      for(let i=0;i<10;i++){
        camera.updateMatrixWorld()
        camera.updateProjectionMatrix()
        let worst=0
        for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
          const point=new T.Vector3(x,y,z).project(camera)
          worst=Math.max(worst,Math.abs(point.x)/limitX,Math.abs(point.y)/limitY)
        }
        if(worst<=1.001)break
        const offset=camera.position.clone().sub(orbit.target)
        const distance=Math.min(orbit.maxDistance,offset.length()*Math.min(1.35,worst*1.04))
        camera.position.copy(orbit.target).addScaledVector(offset.normalize(),distance)
        orbit.update()
      }
    }
    for(const n of [1,2])Object.assign(pose[n],saved[n])
    amount=savedAmount
    arrange()
  }
  function overview(animate=true){
    const before=camera.clone(),startTarget=orbit.target.clone(),wasInside=inside
    orbit.enableDamping=false
    if(!inside&&coasting)orbit.update()
    coasting=false
    look=null
    spinX=spinY=0
    inside=false
    activeRoom=0
    keys.clear()
    $('#view').value='0'
    refresh()
    const target=floor===2?coord(1,-6.2,4.41):floor===1?coord(5.5,-6,1.08):coord(split?3:2,-5.58,2.6)
    const direction=(split?coord(-.354,-1,.607):flat?coord(0,-.0001,1):coord(.63,-.83,1.07)).normalize()
    const narrow=parent.clientWidth<660
    const fitWidth=parent.clientWidth-(narrow?75:105)
    const span=split?28:floor===2&&flat?22:flat?27:31
    const distance=Math.max(split?65:flat?49:47, span*parent.clientHeight/Math.max(180,fitWidth)/.63+5)
    camera.setViewOffset(parent.clientWidth,parent.clientHeight,narrow?26:32,0,parent.clientWidth,parent.clientHeight)
    camera.near=.154
    camera.fov=35
    camera.position.copy(target).addScaledVector(direction,distance)
    let restored=false
    if(!split&&!floor&&!flat&&!cut&&prior){
      target.copy(prior.target);camera.position.copy(prior.position);prior=null;restored=true
    }
    orbit.target.copy(target)
    orbit.update()
    orbit.enableDamping=!reducedMotion.matches
    camera.updateProjectionMatrix()
    if(!restored)fitOverview()
    const after=camera.clone()
    const pivot=wasInside?null:{from:startTarget,to:target.clone(),r0:before.position.distanceTo(startTarget),r1:after.position.distanceTo(target)}
    transition=animate&&!reducedMotion.matches?{before,after,pivot,start:motion?.time??performance.now()}:null
    if(transition){camera.position.copy(before.position);camera.quaternion.copy(before.quaternion)}
  }
  function visit(id){
    if(!rooms[id-1]) return choose(0)
    const [,,target,angle]=rooms[id-1]
    const before=camera.clone()
    split=false;inside=true
    look=null
    spinX=spinY=0
    keys.clear()
    activeRoom=id
    floor=roomFloor(id)
    flat=cut=false
    $('#view').value=String(id)
    camera.clearViewOffset()
    camera.near=.023
    camera.fov=angle+(parent.clientWidth<600?10:0)
    camera.position.copy(coord(...rooms[id-1][1]))
    camera.rotation.order='YXZ'
    camera.lookAt(coord(...target))
    camera.updateProjectionMatrix()
    yaw=camera.rotation.y
    pitch=camera.rotation.x
    transition=reducedMotion.matches?null:{before,after:camera.clone(),start:performance.now()}
    refresh()
  }
  function resize(){
    const w=parent.clientWidth,h=parent.clientHeight
    if(!w||!h) return
    if(!inside&&camera.view?.enabled){
      camera.setViewOffset(w,h,w<660?26:32,0,w,h)
    }
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    dirty=true
  }
  let resizeEnd
  window.addEventListener('resize',()=>{
    clearTimeout(resizeEnd)
    resizeEnd=setTimeout(()=>{if(!inside&&parent.clientWidth)overview(false)},180)
  })
  resize()
  new ResizeObserver(resize).observe(parent)
  parent.addEventListener('transitionend',e=>{if(e.propertyName==='left'&&!inside) overview()})
  orbit.addEventListener('change',()=>{dirty=true;coasting=orbit.enableDamping})
  orbit.addEventListener('start',()=>{transition=null})
  $('#view').disabled=false
  $('#view').onchange=e=>{visit(+e.target.value);e.target.blur()}
  for(const el of document.querySelectorAll('[data-level]')){
    el.onclick=()=>{ink(el);if(+el.dataset.level===0)allFloors();else choose(+el.dataset.level)}
  }
  $('#reset').onclick=()=>{ink($('#reset'));choose(0)}
  $('#top').onclick=()=>{split=false;flat=!flat;overview();ink($('#top'))}
  $('#cut').onclick=()=>{cut=!cut;if(inside||split){split=false;overview()}else refresh();ink($('#cut'))}
  function locate(detail){
    split=false;floor=detail.level
    visit(detail.room)
  }
  window.removeEventListener('locate',queueLocation)
  window.addEventListener('locate',e=>locate(e.detail))
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return
    markTap={x:e.clientX,y:e.clientY,id:e.pointerId,time:e.timeStamp}
    if(!inside)return
    if(transition){camera.copy(transition.after);transition=null;arrange();dirty=true}
    spinX=spinY=0
    yaw=camera.rotation.y
    pitch=camera.rotation.x
    look={x:e.clientX,y:e.clientY,id:e.pointerId,time:e.timeStamp,startX:e.clientX,startY:e.clientY}
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(!inside||look?.id!==e.pointerId)return
    const dx=e.clientX-look.x,dy=e.clientY-look.y
    const seconds=Math.max(.008,(e.timeStamp-look.time)/1000)
    const velocity=(previous,distance)=>Math.max(-950,Math.min(950,previous*.45+.55*distance/seconds))
    spinX=velocity(spinX,dx)
    spinY=velocity(spinY,dy)
    Object.assign(look,{x:e.clientX,y:e.clientY,time:e.timeStamp})
    turn(dx,dy)
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(marking&&e.type==='pointerup'&&markTap?.id===e.pointerId){
      const moved=Math.hypot(e.clientX-markTap.x,e.clientY-markTap.y)
      if(moved<10&&e.timeStamp-markTap.time<700)placeMark(e.clientX,e.clientY)
    }
    if(!motion&&!marking&&!inside&&e.type==='pointerup'&&markTap?.id===e.pointerId&&Math.hypot(e.clientX-markTap.x,e.clientY-markTap.y)<8&&e.timeStamp-markTap.time<600){
      const hit=pick(e.clientX,e.clientY)
      if(hit){
        if(split)choose(hit.point.y>3.14?2:1)
        else if(floor)visit(nearestRoom(hit.point))
        else toggleSplit()
      }
    }
    markTap=null
    if(look?.id!==e.pointerId)return
    if(e.type!=='pointerup'||e.timeStamp-look.time>75||reducedMotion.matches)spinX=spinY=0
    look=null
  }
  canvas.onwheel=e=>{
    if(!inside)return
    camera.fov=Math.min(95,Math.max(36,camera.fov+e.deltaY*.038))
    camera.updateProjectionMatrix()
    dirty=true
  }
  window.addEventListener('keydown',e=>{
    if(!inside||!user||modal.open||choices.open||/SELECT|INPUT|TEXTAREA/.test(e.target.tagName)) return
    if(e.code==='Escape')overview()
    else keys.add(e.code)
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>{keys.clear();look=null;spinX=spinY=0})
  for(const el of document.querySelectorAll('[data-key]')){
    el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);keys.add(el.dataset.key)}
    el.onlostpointercapture=()=>keys.delete(el.dataset.key)
  }
  let last=performance.now(),lastSample=0,primed=false,revealed=false
  function tick(now){
    const dt=Math.min(1/30,(now-last)/1000)
    last=now
    const onMap=document.body.dataset.tab==='model'||wide.matches
    if(!onMap){
      if(!primed&&parent.clientWidth){
        primed=true
        renderer.shadowMap.needsUpdate=false
        renderer.render(scene,camera)
      }
      requestAnimationFrame(tick)
      return
    }
    if(!revealed){
      revealed=true
      renderer.shadowMap.needsUpdate=false
      dirty=true
    }
    if(motion){
      const t=Math.max(0,Math.min(1,(now-motion.time)/650)),k=1-(1-t)**4
      amount=t===1?motion.goal:motion.a+(motion.goal-motion.a)*k
      for(const n of [1,2]){
        for(const key of ['lift','height','span']){
          const f=motion.from[n][key],to=motion.to[n][key]
          const u=key==='span'&&to<1?Math.min(1,k*1.8):k
          pose[n][key]=t===1?to:f+(to-f)*u
        }
      }
      arrange()
      renderer.shadowMap.needsUpdate=true
      if(t===1){motion=null;refresh()}
    }
    if(transition){
      const {before,after,start}=transition
      const factor=Math.min(1,Math.max(0,(now-start)/(inside?820:650)))
      const k=!inside?1-(1-factor)**4:factor<.5?4*factor*factor*factor:1-Math.pow(-2*factor+2,3)/2
      camera.position.lerpVectors(before.position,after.position,k)
      camera.quaternion.slerpQuaternions(before.quaternion,after.quaternion,k)
      if(transition.pivot){
        const {from,to,r0,r1}=transition.pivot
        const center=from.clone().lerp(to,k)
        camera.position.set(0,0,r0+(r1-r0)*k).applyQuaternion(camera.quaternion).add(center)
        orbit.target.copy(center)
      }
      if(inside){
        for(const {node,layer} of parts){
          if(layer.startsWith('C'))node.visible=camera.position.y<(floor===1?3.14:6.45)
          if(layer==='2'&&floor===1)node.visible=camera.position.y<3.14
        }
      }
      camera.fov=before.fov+(after.fov-before.fov)*k
      camera.updateProjectionMatrix()
      dirty=true
      if(factor===1){transition=null;arrange();renderer.shadowMap.needsUpdate=true}
    }
    if(!inside&&!transition&&coasting){
      orbit.enableDamping=!reducedMotion.matches
      orbit.dampingFactor=1-Math.exp(-6.4*dt)
      coasting=false
      orbit.update()
    }
    if(inside&&!look&&(spinX||spinY)){
      const decay=Math.exp(-5.4*dt)
      if(reducedMotion.matches||modal.open||choices.open)spinX=spinY=0
      else{
        turn(spinX*(1-decay)/5.4,spinY*(1-decay)/5.4)
        spinX*=decay
        spinY*=decay
        if(Math.hypot(spinX,spinY)<4)spinX=spinY=0
      }
    }
    if(inside&&keys.size&&!modal.open&&!choices.open){
      const down=(a,b)=>Number(keys.has(a)||keys.has(b))
      const x=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')
      const z=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')
      const v=new T.Vector3(Math.cos(yaw)*x-Math.sin(yaw)*z,down('KeyE')-down('KeyQ'),-Math.sin(yaw)*x-Math.cos(yaw)*z)
      camera.position.addScaledVector(v.normalize(),dt*1.8)
      dirty=true
    }
    if(dirty){
      renderer.render(scene,camera)
      positionPins()
      if(!motion&&!transition||now-lastSample>64){
        lastSample=now;window.captureGlass?.(canvas);window.paintControls?.()
      }
      dirty=false
    }
    requestAnimationFrame(tick)
  }
  overview(false)
  if(pendingLocation) locate(pendingLocation)
  requestAnimationFrame(()=>tick(performance.now()))
  $('#loading').hidden=true
}
let started=false
function loadEngine(){
  if(window.Lyceum3D)return Promise.resolve()
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.onload=resolve
    script.onerror=reject
    script.src='assets/engine.js'
    document.head.append(script)
  })
}
function ensureModel(){
  if(started||!user||(!wide.matches&&current!=='model'))return
  started=true
  loadEngine().then(()=>new Promise(resolve=>requestAnimationFrame(resolve))).then(startModel).catch(error=>{
    console.error(error)
    document.body.classList.add('no-webgl')
    $('#loading').innerHTML='<b>3D-карта недоступна</b><span>Для нее нужен WebGL 2. Пока можно посмотреть холл, столовую, классы и шкафчики на фото.</span><button class="primary">Открыть галерею</button>'
    $('#loading button').onclick=()=>showGallery(1)
  })
}
function warmModel(){
  if(started||!user)return
  const start=()=>{
    if(started||!user)return
    started=true
    loadEngine().then(()=>new Promise(resolve=>requestAnimationFrame(resolve))).then(startModel).catch(error=>{
      started=false
      console.error(error)
    })
  }
  if(window.requestIdleCallback) requestIdleCallback(start,{timeout:2200})
  else setTimeout(start,900)
}
const wide=matchMedia('(min-width:761px)')
for(const el of document.querySelectorAll('[data-level]')){
  el.addEventListener('click',()=>{
    if(document.querySelector('#scene canvas'))return
    const next=+el.dataset.level
    $('#floors').style.setProperty('--slot',next)
    document.querySelectorAll('[data-level]').forEach(button=>button.setAttribute('aria-pressed',+button.dataset.level===next))
  })
}
ensureModel()
window.addEventListener('tickets-changed',()=>{
  if(current==='model'||wide.matches) ensureModel()
  else warmModel()
})
wide.addEventListener('change',e=>{if(e.matches)ensureModel()})
window.addEventListener('model-open',()=>{
  ensureModel()
  window.dispatchEvent(new Event('resize'))
})
