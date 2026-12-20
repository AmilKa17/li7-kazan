// Geometry, cameras and gallery from the supplied Lyceum7 reconstruction.
const gallery = [1,6,5,9,10]
let walkIndex=1
let galleryIndex=1
let walkToken=0
let galleryToken=0
let walkSwiped=false
const walk=$('#walk')
function roomTitle(id){return rooms[id-1]?.[0]||'Лицей'}
function photoSrc(id){return `assets/render-${id}.jpg`}
// Decode only the image that will actually become visible.
async function swapPhoto(img,id,direction,valid){
  const next=new Image()
  next.src=photoSrc(id)
  await next.decode().catch(()=>{})
  if(!valid()||!img.isConnected||!next.naturalWidth)return
  img.getAnimations().forEach(a=>a.cancel())
  const existing=img.parentElement.querySelector('.leaving-photo')
  existing?.remove()
  if(!reducedMotion.matches&&img.complete&&img.naturalWidth){
    const old=img.cloneNode()
    old.removeAttribute('id')
    old.className='leaving-photo'
    old.setAttribute('aria-hidden','true')
    img.after(old)
    const timing={duration:320,easing:'cubic-bezier(.22,.74,.18,1)'}
    old.animate([{transform:'none',opacity:1},{transform:'translateX('+(-direction*13)+'%)',opacity:0}],timing).onfinish=()=>old.remove()
    img.animate([{transform:'translateX('+(direction*15)+'%)',opacity:.25},{transform:'none',opacity:1}],timing)
  }
  img.src=next.src
  img.alt=roomTitle(id)
}
async function changeView(offset){
  walkIndex=(walkIndex+offset+gallery.length)%gallery.length
  const id=gallery[walkIndex]
  const token=++walkToken
  walk.querySelector('b').textContent=roomTitle(id)
  await swapPhoto(walk.querySelector('img:not(.leaving-photo)'),id,Math.sign(offset),()=>token===walkToken)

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
  const direction=index<galleryIndex?-1:1
  galleryIndex=(index+gallery.length)%gallery.length
  const id = gallery[galleryIndex]
  const title=`Галерея ЛИ7 · ${galleryIndex+1} / ${gallery.length}`
  const current=$('#gallery-image')
  if(modal.open&&current&&$('#sheet-title')?.textContent.startsWith('Галерея')){
    const token=++galleryToken
    $('#sheet-title').textContent=title
    content.querySelector('.gallery-controls b').textContent=roomTitle(id)
    bindGalleryControls()
    await swapPhoto(current,id,direction,()=>token===galleryToken)
    return
  }
  sheet(title,`
    <div class="gallery-viewport"><img id="gallery-image" src="${photoSrc(id)}" alt="${roomTitle(id)}"></div>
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

let pendingLocation, requestedLevel
$('#floors').addEventListener('click',event=>{
  const el=event.target.closest('[data-level]')
  if(!el||$('#scene').classList.contains('ready'))return
  pendingLocation=null
  requestedLevel=+el.dataset.level
  $('#floors').style.setProperty('--slot',requestedLevel)
  for(const tab of document.querySelectorAll('[data-level]'))tab.setAttribute('aria-pressed',tab===el)
})
function queueLocation(event){ requestedLevel=null;pendingLocation=event.detail }
window.addEventListener('locate',queueLocation)
async function startModel(){
  const T = window.Lyceum3D
  const parent = $('#scene')

  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d',{alpha:true})
  const camera=new T.Camera(35,1,.15,250)
  const orbit=new T.Orbit(camera,canvas)
  Object.assign(orbit,{minDistance:.5,maxDistance:180,maxPolarAngle:Math.PI*.499,
    rotateSpeed:.78,panSpeed:.85,enableDamping:!reducedMotion.matches,dampingFactor:.08})
  const keys=new Set(),coord=(x,y,z)=>new T.Vector3(x,z,-y)
  const mobile=navigator.maxTouchPoints>0||innerWidth<800
  const url=location.protocol==='file:'&&window.embeddedMap||new URL('assets/lyceum.glb',document.baseURI).href
  const renderer={clippingPlanes:[],shadowMap:{needsUpdate:true}}
  let worker,driver,rest,rendering=false,latest=null,loaded=false,request=0,pendingHit
  let settleTimer,frameStart=0,ratio=mobile?1:1.125,fastFrames=0
  const frameVisible=()=>user&&!document.hidden&&(wide.matches||current==='model')
  function returnPick(id,point){
    if(id!==request||!pendingHit)return
    pendingHit(point?{point:new T.Vector3(...point)}:null)
    pendingHit=null
  }
  function invalidateHit(){
    pendingHit?.(null)
    pendingHit=null
    request++
  }
  window.addEventListener('route-change',invalidateHit)
  function pick(clientX,clientY){
    const r=canvas.getBoundingClientRect()
    if(!r.width||!r.height||motion||transition||pendingHit)return Promise.resolve(null)
    const x=(clientX-r.left)/r.width,y=(clientY-r.top)/r.height
    if(!worker)return Promise.resolve(driver.pick(x,y))
    return new Promise(resolve=>{
      pendingHit=resolve
      worker.postMessage({type:'pick',x,y,request:++request})
    })
  }
  function present(image){
    rendering=false
    const elapsed=performance.now()-frameStart
    if(frameVisible()){
      if(canvas.width!==image.width||canvas.height!==image.height){
        canvas.width=image.width;canvas.height=image.height
      }
      ctx.clearRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(image,0,0)
      if(!loaded){
        loaded=true;$('#loading').hidden=true
        parent.classList.add('ready')
        if(requestedLevel!=null){
          if(requestedLevel)choose(requestedLevel)
          else if(floor||inside)choose(0)
          requestedLevel=null
        }
        if(!reducedMotion.matches)canvas.animate([{opacity:0},{opacity:1}],220)
      }
      if(!latest&&!motion&&!transition&&!coasting&&!look){
        parent.classList.remove('moving')
        window.captureGlass?.(canvas);window.paintControls?.()
      }
      // Hold a stable render target across short bursts. Avoid reallocating every frame.
      if(elapsed>38){ratio=Math.max(.625,ratio-.125);fastFrames=0}
      else if(elapsed<16&&++fastFrames>=12){
        ratio=Math.min(mobile?1:1.25,ratio+.125)
        fastFrames=0
      }
    }
    image.close?.()
    if(latest&&frameVisible()){
      const frame=latest;latest=null;send(frame)
    }else latest=null
  }
  function send(frame){
    frameStart=performance.now();rendering=true
    if(worker)worker.postMessage(frame)
    else present(driver.render(frame))
  }
  if(window.Worker&&window.OffscreenCanvas&&location.protocol!=='file:'){
    try{
      worker=new Worker('assets/render-map.js?v=6')
      rest=await new Promise((resolve,reject)=>{
        worker.onerror=e=>{if(loaded)mapFailed(e);else reject(e)}
        worker.onmessage=({data})=>{
          if(data.error){if(rest)mapFailed(data.error);else reject(Error(data.error))}
          else if(data.rest)resolve(data.rest)
          else if(data.bitmap)present(data.bitmap)
          else returnPick(data.request,data.point)
        }
        worker.postMessage({type:'init',url,mobile})
      })
    }catch(error){worker?.terminate();worker=null;console.warn('Резервная карта',error)}
  }
  if(!worker){
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='assets/render-map.js';script.onload=resolve;script.onerror=reject;document.head.append(script)
    })
    driver=await createMapRenderer(document.createElement('canvas'),url,mobile)
    rest=driver.rest
  }
  const nodes=rest.map(([name,pos,scale])=>({name,position:new T.Vector3(...pos),scale:new T.Vector3(...scale),visible:true}))
  function scheduleFrame(width,height){
    const moving=motion||transition||coasting||look||spinX||spinY||keys.size
    const pixels=moving?(mobile?540000:1000000):2350000
    const dpr=Math.min(devicePixelRatio,moving?ratio:mobile?1.45:1.6,Math.sqrt(pixels/(width*height)))
    const packed=new Float32Array(nodes.length*7)
    for(let i=0;i<nodes.length;i++){
      const n=nodes[i]
      n.position.toArray(packed,7*i)
      n.scale.toArray(packed,7*i+3)
      packed[7*i+6]=Number(n.visible)
    }
    const frame={w:Math.max(1,Math.round(width*dpr)),h:Math.max(1,Math.round(height*dpr)),
      position:camera.position.toArray(),rotation:camera.quaternion.toArray(),projection:camera.projectionMatrix.toArray(),
      transforms:packed,
      planes:renderer.clippingPlanes.map(p=>[p.normal.toArray(),p.constant]),inside,
      shadow:renderer.shadowMap.needsUpdate||latest?.shadow||false}
    renderer.shadowMap.needsUpdate=false
    if(rendering)latest=frame
    else send(frame)
    if(moving){
      parent.classList.add('moving')
      clearTimeout(settleTimer)
      settleTimer=setTimeout(()=>{invalidate()},170)
    }else clearTimeout(settleTimer)
  }
  parent.append(canvas)
  let last=performance.now(),raf=0,inTick=false
  let flat=false,inside=false,dirty=false,transition=null,look=null
  let yaw=0,pitch=0,spinX=0,spinY=0,coasting=false
  let marking=false,draft=null,markTap=null
  const pinIcon=icon('pin',16)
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
    $('#mark-hint').hidden=!marking
    if(marking)toast('Коснитесь места поломки на карте лицея')
    invalidate()
  }
  async function placeMark(clientX,clientY){
    if(modal.open||choices.open)return
    let hit
    try{hit=await pick(clientX,clientY);if(!marking||!frameVisible())return}
    catch(error){
      console.error(error)
      return toast('Не удалось отметить место на карте лицея')
    }
    if(!hit)return toast('Коснитесь самой модели интерната')
    const room=inside?activeRoom:nearestRoom(hit.point)
    draft={x:+hit.point.x.toFixed(3),y:+hit.point.y.toFixed(3),z:+hit.point.z.toFixed(3),room}
    invalidate()
    create('',room,draft)
  }
  $('#mark').onclick=()=>setMarking(!marking)
  window.addEventListener('tickets-changed',()=>{
    if(!user||role>1)setMarking(false)
    if(!modal.open)draft=null
    invalidate()
  })
  function turn(dx,dy){
    yaw-=dx*.004
    pitch=Math.max(-1.54,Math.min(1.54,pitch-dy*.004))
    camera.rotation.set(pitch,yaw,0,'YXZ')
    invalidate()
  }
  const overlay=$('#markers')
  $('#heatToggle').onclick=()=>{
    const on=overlay.classList.toggle('thermal')
    $('#heatToggle').setAttribute('aria-pressed',on)
    toast(on?'Открытые заявки · чем краснее, тем больше':'Метки заявок')
  }
  const note=document.createElement('div')
  note.className='model-note'
  parent.append(note)
  const points=rooms.map(([,position,target],i)=>{
    const point=i===0?coord(.66,-.75,4.81):coord(...position).lerp(coord(...target),.42)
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
  function positionPins(width,height){
    const occupied=[]
    for(const {button,id,point} of destinations){
      const on=floor===roomFloor(id)&&flat&&!inside&&!marking&&pose[floor].height<.24
      if(!on){if(!button.hidden)button.hidden=true;continue}
      const p=transformPoint(point.clone(),floor).project(camera)
      const x=(p.x+1)*width/2,y=(1-p.y)*height/2
      button.hidden=Math.abs(p.z)>1||x<35||x>width-65||y<110||y>height-130||occupied.some(r=>Math.abs(x-r.x)<76&&Math.abs(y-r.y)<28)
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
    if(user&&!split&&!motion&&!transition)for(const item of tickets){
      if(item.state>=2||(floor&&floor!==item.floor))continue
      const point=item.mx!=null?new T.Vector3(item.mx,item.my,item.mz):item.room?points[item.room-1]:null
      if(!point)continue
      if(inside&&item.mx==null&&item.room!==activeRoom)continue
      const p=transformPoint(point.clone(),item.floor).project(camera)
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
      pin.style.left=x+'px'
      pin.style.top=y+'px'
      if(pin.items&&pin.items.every((t,i)=>t===items[i]))return
      pin.items=items
      pin.style.setProperty('--hot',Math.min(1,items.length/4))
      pin.style.setProperty('--tone',String(Math.max(0,63-items.length*17)))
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
  // Separate the two actual GLB storeys. The common stair returns to its
  // surveyed coordinates before a marker can be placed.
  // Preserve the GLB rest pose. Each storey scales about its own slab,
  // not the origin of the complete building.
  const parts=nodes.map(node=>({node,layer:node.name.split('_')[0].slice(1),pos:node.position.clone(),scale:node.scale.clone()}))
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
        // Shared landing retracts before the gap opens.
        const k=Math.max(.001,1-amount*2)
        node.visible=k>.01
        node.scale.copy(scale).multiplyScalar(k)
        node.position.copy(pos);node.position.y+=Math.min(.5,amount)*14
      }else node.visible=inside&&(!transition||camera.position.y<6.45&&camera.position.y<(floor===1?3.14:6.45))
    }
    invalidate()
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
    split=false;floor=n;flat=!!n
    setMarking(false);overview()
  }
  function toggleSplit(){
    remember()
    split=!split;floor=0;flat=false
    setMarking(false);overview()
  }
  function allFloors(){
    if(inside||floor){floor=0;split=true;flat=false;setMarking(false);overview()}
    else toggleSplit()
  }
  function refresh(){
    updateChoices($('.tour'))
    if(marking&&(!user||role>1))setMarking(false)
    note.textContent=marking?'Отметка поломки: коснитесь места на карте':inside?rooms[activeRoom-1][0]:'Карта ЛИ7 · снятые участки двух этажей'
    $('#mark').hidden=!user||role>1
    parent.classList.toggle('interior',inside)
    $('#fly').hidden=!inside

    $('#top').setAttribute('aria-pressed',flat)
    $('#top span').textContent=flat?'3D':'2D'
    $('#floors').style.setProperty('--slot',floor)
    document.querySelectorAll('[data-level]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.level===floor))
    orbit.enabled=!inside
    separate()
    if(floor&&!inside&&!marking)note.textContent='Нажмите на помещение для входа'
    if(split)note.textContent='Выберите этаж'
    else if(!inside&&!floor&&!marking)note.textContent=''
    note.hidden=!note.textContent
    // The stairwell is shared. Slice it at the slab instead of hiding the whole staircase.
    const planes=[]
    if(!inside){
      if(floor===2&&!motion)planes.push(new T.Plane(new T.Vector3(0,1,0),-3.14))
      if(floor===1&&!motion)planes.push(new T.Plane(new T.Vector3(0,-1,0),3.10))
    }
    renderer.clippingPlanes=planes
    renderer.shadowMap.needsUpdate=true;invalidate()
  }
  function overview(animate=true){
    invalidateHit()
    const before=camera.clone(),startTarget=orbit.target.clone(),wasInside=inside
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
    if(!split&&!floor&&!flat&&prior){
      target.copy(prior.target);camera.position.copy(prior.position);prior=null
    }
    orbit.target.copy(target)
    orbit.update()
    orbit.enableDamping=!reducedMotion.matches
    camera.updateProjectionMatrix()
    const after=camera.clone()
    const pivot=wasInside?null:{from:startTarget,to:target.clone(),r0:before.position.distanceTo(startTarget),r1:after.position.distanceTo(target)}
    transition=animate&&!reducedMotion.matches?{before,after,pivot,start:motion?.time??performance.now()}:null
    if(transition){camera.position.copy(before.position);camera.quaternion.copy(before.quaternion)}
  }
  function visit(id){
    invalidateHit()
    if(!rooms[id-1])return choose(0)
    const [,,target,angle]=rooms[id-1]
    const before=camera.clone()
    split=false;inside=true
    look=null
    spinX=spinY=0
    keys.clear()
    activeRoom=id
    floor=roomFloor(id)
    flat=false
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

    camera.aspect=w/h
    camera.updateProjectionMatrix()
    invalidate()
  }

  resize()
  let previousWidth=parent.clientWidth,previousHeight=parent.clientHeight
  new ResizeObserver(()=>{
    const w=parent.clientWidth,h=parent.clientHeight
    if(!w||!h||previousWidth===w&&previousHeight===h)return
    previousWidth=w;previousHeight=h
    resize()
    if(!inside)overview(false)
  }).observe(parent)
  orbit.addEventListener('change',()=>{invalidate();coasting=orbit.enableDamping})
  orbit.addEventListener('start',()=>{transition=null})
  $('#view').disabled=false
  $('#view').onchange=e=>{visit(+e.target.value);e.target.blur()}
  for(const el of document.querySelectorAll('[data-level]')){
    el.onclick=()=>{
      const n=+el.dataset.level
      if(!loaded||n===floor&&n&&!inside)return
      if(n===0)allFloors();else choose(n)
    }
  }
  $('#reset').onclick=()=>{ink($('#reset'));requestedLevel=null;choose(0)}
  $('#top').onclick=()=>{split=false;flat=!flat;overview();ink($('#top'))}

  function locate(detail){
    if(detail.room)visit(detail.room)
    else choose(detail.level)
  }
  window.removeEventListener('locate',queueLocation)
  window.addEventListener('locate',e=>locate(e.detail))
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return
    markTap={x:e.clientX,y:e.clientY,id:e.pointerId,time:e.timeStamp}
    if(!inside)return
    if(transition){camera.copy(transition.after);transition=null;arrange();invalidate()}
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
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=async e=>{
    if(marking&&e.type==='pointerup'&&markTap?.id===e.pointerId){
      const moved=Math.hypot(e.clientX-markTap.x,e.clientY-markTap.y)
      if(moved<10&&e.timeStamp-markTap.time<700)placeMark(e.clientX,e.clientY)
      markTap=null
    }
    if(loaded&&!motion&&!marking&&!inside&&e.type==='pointerup'&&markTap?.id===e.pointerId&&Math.hypot(e.clientX-markTap.x,e.clientY-markTap.y)<8&&e.timeStamp-markTap.time<600){
      markTap=null
      const hit=await pick(e.clientX,e.clientY)
      if(!frameVisible()||motion||inside||modal.open||marking||!user)return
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
    if(spinX||spinY)wakeMap()
  }
  canvas.onwheel=e=>{
    if(!inside)return
    camera.fov=Math.min(95,Math.max(36,camera.fov+e.deltaY*.038))
    camera.updateProjectionMatrix()
    invalidate()
  }
  window.addEventListener('keydown',e=>{
    if(!inside||!user||modal.open||choices.open||/SELECT|INPUT|TEXTAREA/.test(e.target.tagName)) return
    if(e.code==='Escape')overview()
    else {keys.add(e.code);wakeMap()}
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>{keys.clear();look=null;spinX=spinY=0})
  for(const el of document.querySelectorAll('[data-key]')){
    el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);keys.add(el.dataset.key);wakeMap()}
    el.onlostpointercapture=()=>keys.delete(el.dataset.key)
  }

  function wakeMap(){
    if(!raf&&!inTick&&frameVisible())raf=requestAnimationFrame(tick)
  }
  function invalidate(){dirty=true;wakeMap()}
  function tick(now){
    raf=0
    const dt=Math.max(0,Math.min(1/30,(now-last)/1000))
    last=now
    if(!frameVisible()){keys.clear();return}
    inTick=true
    if(motion){
      const t=Math.max(0,Math.min(1,(now-motion.time)/530)),k=t*t*(3-2*t)
      amount=t===1?motion.goal:motion.a+(motion.goal-motion.a)*k
      for(const n of [1,2]){
        for(const key of ['lift','height','span']){
          const f=motion.from[n][key],to=motion.to[n][key]
          const u=key==='span'&&to<1?Math.min(1,k*1.8):k
          pose[n][key]=t===1?to:f+(to-f)*u
        }
      }
      arrange()
      if(t===1){motion=null;refresh()}
    }
    if(transition){
      const {before,after,start}=transition
      const factor=Math.min(1,Math.max(0,(now-start)/(inside?580:530)))
      const k=factor*factor*(3-2*factor)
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
      invalidate()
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
      invalidate()
    }
    if(dirty&&!inside&&!transition){
      camera.near=Math.max(.08,Math.min(16,(camera.position.distanceTo(orbit.target)-18)*.5))
      camera.updateProjectionMatrix()
    }
    if(dirty&&user&&(wide.matches||current==="model")){
      camera.updateMatrixWorld()
      const width=parent.clientWidth,height=parent.clientHeight
      if(width&&height){
        positionPins(width,height)
        scheduleFrame(width,height)
      }
      dirty=false
    }
    inTick=false
    if(dirty||motion||transition||coasting||(!look&&(spinX||spinY))||keys.size)wakeMap()
  }
  window.addEventListener('model-open',invalidate)
  wide.addEventListener('change',invalidate)
  window.addEventListener('route-change',()=>{keys.clear();spinX=spinY=0;look=markTap=null})
  document.addEventListener('visibilitychange',()=>{invalidate();keys.clear()})
  overview(false)
  if(pendingLocation) locate(pendingLocation)
  wakeMap()
}
let started=false
async function loadEngine(){
  if(location.protocol==='file:'&&window.demoState&&!window.embeddedMap){
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='assets/offline-map.js'
      script.onload=resolve;script.onerror=reject;document.head.append(script)
    })
  }
  if(window.Lyceum3D)return Promise.resolve()
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.onload=resolve
    script.onerror=reject
    script.src='assets/engine.js'
    document.head.append(script)
  })
}
function preloadMap(){
  if(preloadMap.done||!user)return
  preloadMap.done=true
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    loadEngine().catch(()=>{})
    if(location.protocol!=='file:')fetch(new URL('assets/lyceum.glb',document.baseURI),{cache:'force-cache'}).catch(()=>{})
    ensureModel()
  }))
}
function ensureModel(){
  if(started||!user)return
  started=true
  requestAnimationFrame(()=>requestAnimationFrame(()=>loadEngine().then(startModel).catch(mapFailed)))
}
function mapFailed(error){
    console.error(error)
    document.body.classList.add('no-webgl')
    $('#loading').hidden=false
    $('#loading').innerHTML='<b>3D-карта недоступна</b><span>Для нее нужен WebGL 2. Пока можно посмотреть холл, столовую, классы и шкафчики на фото.</span><button class="primary">Открыть галерею</button>'
    $('#loading button').onclick=()=>showGallery(1)
}
const wide=matchMedia('(min-width:761px)')
window.addEventListener('tickets-changed',()=>{preloadMap();if(wide.matches)ensureModel()})
wide.addEventListener('change',e=>{if(e.matches)ensureModel()})
window.addEventListener('model-open',ensureModel)
