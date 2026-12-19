// Geometry, cameras and gallery from the supplied Lyceum7 reconstruction.
const gallery = [1,6,5,9,10]
let walkIndex=1
const walk=$('#walk')
function changeView(offset){
  walkIndex=(walkIndex+offset+gallery.length)%gallery.length
  const id=gallery[walkIndex]
  const image=new Image()
  image.alt=''
  image.src=`assets/render-${id}.jpg`
  image.onload=()=>{
    if(gallery[walkIndex]!==id)return
    const old=walk.querySelector('img')
    old.after(image)
    walk.querySelector('b').textContent=rooms[id-1][0]
    if(reducedMotion.matches)old.remove()
    else image.animate([{opacity:0,scale:1.02},{opacity:1,scale:1}],{duration:520,easing:'cubic-bezier(.22,1,.36,1)'}).onfinish=()=>old.remove()
  }
}
for(const button of walk.querySelectorAll('[data-move]')){
  button.innerHTML=icon(button.dataset.move==='1'?'arrow':'back',20)
  button.onclick=()=>changeView(+button.dataset.move)
}
walk.addEventListener('click',e=>{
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
    if(Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy)*1.4)(dx>0?$('#prev'):$('#next')).click()
  }
  image.onpointercancel=()=>{start=null}
}
function showGallery(index) {
  const id = gallery[index]
  const title=`Галерея ЛИ7 · ${index+1} / ${gallery.length}`
  const current=$('#gallery-image')
  if(modal.open&&current&&$('#sheet-title')?.textContent.startsWith('Галерея')){
    $('#sheet-title').textContent=title
    current.parentElement.querySelector('.gallery-controls b').textContent=rooms[id-1][0]
    if(reducedMotion.matches){
      current.src=`assets/render-${id}.jpg`
      current.alt=rooms[id-1][0]
    }else{
      current.style.opacity='0'
      const next=new Image()
      next.id='gallery-image'
      next.alt=rooms[id-1][0]
      next.style.opacity='0'
      next.src=`assets/render-${id}.jpg`
      next.onload=()=>{
        current.replaceWith(next)
        bindGalleryImage(next)
        requestAnimationFrame(()=>{next.style.opacity='1'})
      }
    }
    return
  }
  sheet(title,`
    <img id="gallery-image" src="assets/render-${id}.jpg" alt="${rooms[id-1][0]}">
    <div class="gallery-controls"><button id="prev" aria-label="Назад">${icon('back')}</button>
    <b>${rooms[id-1][0]}</b><button id="next" aria-label="Далее">${icon('arrow')}</button></div>`)
  $('#prev').onclick = ()=>showGallery((index+gallery.length-1)%gallery.length)
  $('#next').onclick = ()=>showGallery((index+1)%gallery.length)
  bindGalleryImage($('#gallery-image'))
}
$('#photos').onclick = ()=>showGallery(Math.max(0,gallery.indexOf(+$('#view').value)))
$('#help').onclick = ()=>sheet('О карте лицея',`<p>Лицей-интернат №7, Казань. На карте снятые участки: лестница, коридор, столовая, холл, классы и шкафчики. Масштаб и положение комнат приблизительные.</p>
  <p>Поверните модель одним пальцем. Двумя пальцами можно перемещать и приближать ее. Выберите этаж сверху или помещение внизу.</p>
  <p>Чтобы сообщить о поломке, нажмите кнопку с булавкой и коротко коснитесь нужного места на модели. Затем заполните обращение.</p>
  <p>Внутри помещения проведите по экрану для осмотра, перемещайтесь стрелками или WASD. На клавиатуре Q и E меняют высоту. Кнопка со стрелкой по кругу вернет общий вид.</p>`)
rooms.forEach(([label],i)=>$('#view').add(new Option(label,i+1)))
$('#view').disabled=true
updateChoices($('.tour'))

let pendingLocation
function queueLocation(event){ pendingLocation=event.detail }
window.addEventListener('locate',queueLocation)
async function startModel(){
  const T = window.Lyceum3D
  const parent = $('#scene')
  const renderer = new T.Renderer({alpha:true,antialias:true})
  const canvas = renderer.domElement
  const scene = new T.Scene()
  const camera = new T.Camera(35,1,.15,250)
  const orbit = new T.Orbit(camera,canvas)
  const keys = new Set()
  const coord = (x,y,z)=>new T.Vector3(x,z,-y)
  const smallGPU = navigator.maxTouchPoints>0
  renderer.setPixelRatio(Math.min(devicePixelRatio,smallGPU?1.45:1.8))
  renderer.toneMapping=T.tone
  Object.assign(renderer.shadowMap,{enabled:true,type:T.shadowType,autoUpdate:false})
  Object.assign(orbit,{minDistance:.5,maxDistance:150,maxPolarAngle:Math.PI*.499,
    rotateSpeed:smallGPU ? .72 : .88,panSpeed:.85,enableDamping:!reducedMotion.matches,dampingFactor:.08})
  const env = new T.Environment(renderer)
  const room = new T.Room()
  scene.environment=env.fromScene(room,.025).texture
  room.dispose()
  env.dispose()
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
  data.scene.traverse(obj=>{
    if(!obj.isMesh) return
    obj.receiveShadow=obj.castShadow=!obj.material.transparent
    if(obj.material.map) obj.material.map.anisotropy=4
    if(obj.material.transparent) Object.assign(obj.material,{depthWrite:false,side:T.front})
    if(!obj.geometry.boundingBox) obj.geometry.computeBoundingBox()
  })
  parent.append(canvas)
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
    marking=!!on&&role<2
    draft=marking?draft:null
    parent.classList.toggle('marking',marking)
    $('#mark').setAttribute('aria-pressed',marking)
    $('#mark-hint').hidden=!marking
    if(marking)toast('Коснитесь места поломки на карте лицея')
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
  function positionPins(){
    const clusters=[]
    const width=parent.clientWidth,height=parent.clientHeight
    if(user)for(const item of tickets){
      if(item.state>=2||(floor&&floor!==item.floor))continue
      const point=item.mx!=null?new T.Vector3(item.mx,item.my,item.mz):item.room?points[item.room-1]:null
      if(!point)continue
      if(inside&&item.mx==null&&item.room!==activeRoom)continue
      const p=point.clone().project(camera)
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
    note.textContent=marking?'Отметка поломки: коснитесь места на карте':inside?rooms[activeRoom-1][0]:'Карта ЛИ7 · снятые участки двух этажей'
    $('#mark').hidden=!user||role>1
    parent.classList.toggle('interior',inside)
    $('#fly').hidden=!inside
    $('#cut').setAttribute('aria-pressed',cut)
    $('#top').setAttribute('aria-pressed',flat)
    $('#top').textContent=flat?'3D':'2D'
    $('#floors').style.setProperty('--slot',floor)
    document.querySelectorAll('[data-level]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.level===floor))
    orbit.enabled=!inside
    for(const part of data.scene.children){
      const layer=part.name.split('_')[0].slice(1)
      part.visible=inside||layer==='S'||(!layer.startsWith('C')&&(!floor||layer===String(floor)))
    }
    // The stairwell is shared. Slice it at the slab instead of hiding the whole staircase.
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
  function overview(animate=true){
    const before=camera.clone()
    // Flush pending pan/rotation before setting the precise next camera preset.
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
    const target=floor===2?coord(.3,-5.53,4.41):floor===1?coord(3.21,-5.8,1.08):coord(2.85,-5.58,2.6)
    const direction=(flat?coord(0,-.0001,1):coord(.63,-.83,1.07)).normalize()
    const distance=(floor===2?47:49.3)*Math.max(1,1.13/camera.aspect)*(flat?1.25:1)
    camera.near=.154
    camera.fov=35
    camera.position.copy(target).addScaledVector(direction,distance)
    orbit.target.copy(target)
    orbit.update()
    orbit.enableDamping=!reducedMotion.matches
    camera.updateProjectionMatrix()
    transition=animate&&!reducedMotion.matches?{before,after:camera.clone(),start:performance.now()}:null
  }
  function visit(id){
    if(!rooms[id-1]) return overview()
    const [,,target,angle]=rooms[id-1]
    const before=camera.clone()
    inside=true
    look=null
    spinX=spinY=0
    keys.clear()
    activeRoom=id
    floor=roomFloor(id)
    flat=cut=false
    $('#view').value=String(id)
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
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    dirty=true
  }
  resize()
  new ResizeObserver(resize).observe(parent)
  parent.addEventListener('transitionend',e=>{if(e.propertyName==='left'&&!inside) overview()})
  orbit.addEventListener('change',()=>{dirty=true;coasting=orbit.enableDamping})
  orbit.addEventListener('start',()=>{transition=null})
  $('#view').disabled=false
  $('#view').onchange=e=>{visit(+e.target.value);e.target.blur()}
  for(const el of document.querySelectorAll('[data-level]')){
    el.onclick=()=>{floor=+el.dataset.level;cut=flat=false;overview()}
  }
  $('#reset').onclick=()=>{floor=0;cut=flat=false;overview()}
  $('#top').onclick=()=>{flat=!flat;overview()}
  $('#cut').onclick=()=>{cut=!cut;if(inside) overview();else refresh()}
  function locate(detail){
    floor=detail.level
    visit(detail.room)
  }
  window.removeEventListener('locate',queueLocation)
  window.addEventListener('locate',e=>locate(e.detail))
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return
    markTap={x:e.clientX,y:e.clientY,id:e.pointerId,time:e.timeStamp}
    if(!inside)return
    transition=null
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
  let last=performance.now()
  function tick(now){
    const dt=Math.min(1/30,(now-last)/1000)
    last=now
    if(transition){
      const {before,after,start}=transition
      const factor=Math.min(1,Math.max(0,(now-start)/820))
      const k=factor<.5?4*factor*factor*factor:1-Math.pow(-2*factor+2,3)/2
      camera.position.lerpVectors(before.position,after.position,k)
      camera.quaternion.slerpQuaternions(before.quaternion,after.quaternion,k)
      camera.fov=before.fov+(after.fov-before.fov)*k
      camera.updateProjectionMatrix()
      dirty=true
      if(factor===1)transition=null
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
      dirty=false
    }
    requestAnimationFrame(tick)
  }
  overview(false)
  if(pendingLocation) locate(pendingLocation)
  tick(last)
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
  loadEngine().then(startModel).catch(error=>{
    console.error(error)
    document.body.classList.add('no-webgl')
    $('#loading').innerHTML='<b>3D-карта недоступна</b><span>Для нее нужен WebGL 2. Пока можно посмотреть холл, столовую, классы и шкафчики на фото.</span><button class="primary">Открыть галерею</button>'
    $('#loading button').onclick=()=>showGallery(1)
  })
}
const wide=matchMedia('(min-width:761px)')
ensureModel()
window.addEventListener('tickets-changed',ensureModel)
wide.addEventListener('change',e=>{if(e.matches)ensureModel()})
window.addEventListener('model-open',ensureModel)
