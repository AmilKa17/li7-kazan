// Geometry, cameras and gallery from the supplied Lyceum7 reconstruction.
const gallery = [1,6,5,9,10]
function showGallery(index) {
  const id = gallery[index]
  sheet(`Галерея · ${index+1} / ${gallery.length}`,`
    <img id="gallery-image" src="assets/render-${id}.jpg" alt="${rooms[id-1][0]}">
    <div class="gallery-controls"><button id="prev" aria-label="Назад">${icon('back')}</button>
    <b>${rooms[id-1][0]}</b><button id="next" aria-label="Далее">${icon('arrow')}</button></div>`)
  $('#prev').onclick = ()=>showGallery((index+gallery.length-1)%gallery.length)
  $('#next').onclick = ()=>showGallery((index+1)%gallery.length)
}
$('#photos').onclick = ()=>showGallery(Math.max(0,gallery.indexOf(+$('#view').value)))
$('#help').onclick = ()=>sheet('О модели',`<p>Лицей-интернат №7, Казань. Реконструкция по двум видео охватывает только снятые участки. Масштаб и положение комнат приблизительные.</p>
  <p>Поверните модель одним пальцем. Двумя пальцами можно перемещать и приближать ее. Выберите этаж сверху или помещение внизу.</p>
  <p>Внутри помещения проведите по экрану для осмотра, перемещайтесь стрелками или WASD. На клавиатуре Q и E меняют высоту. Кнопка со стрелкой по кругу вернет общий вид.</p>`)
rooms.forEach(([label],i)=>$('#view').add(new Option(label,i+1)))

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
  Object.assign(orbit,{minDistance:.5,maxDistance:150,maxPolarAngle:Math.PI*.499})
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
  })
  parent.append(canvas)
  let flat=false,cut=false,inside=false,dirty=true,transition=null,look=null
  let yaw=0,pitch=0
  function refresh(){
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
    renderer.clippingPlanes=cut?[new T.Plane(new T.Vector3(0,-1,0),floor===1?1.23:4.53)]:[]
    scene.environmentIntensity=inside ? .6 : .38
    sky.intensity=inside?2.45:1.6
    sun.intensity=inside?.47:2.13
    renderer.toneMappingExposure=inside?.98:1.04
    renderer.shadowMap.needsUpdate=dirty=true
  }
  function overview(animate=true){
    const before=camera.clone()
    inside=false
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
    camera.updateProjectionMatrix()
    transition=animate&&!reducedMotion.matches?{before,after:camera.clone(),start:performance.now()}:null
  }
  function visit(id){
    if(!rooms[id-1]) return overview()
    const [,,target,angle]=rooms[id-1]
    const before=camera.clone()
    inside=true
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
  orbit.addEventListener('change',()=>{dirty=true})
  orbit.addEventListener('start',()=>{transition=null})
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
    if(!inside)return
    transition=null
    look=[e.clientX,e.clientY]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(!inside||!look)return
    yaw-=(e.clientX-look[0])*.004
    pitch=Math.max(-1.54,Math.min(1.54,pitch-(e.clientY-look[1])*.004))
    look=[e.clientX,e.clientY]
    camera.rotation.set(pitch,yaw,0,'YXZ')
    dirty=true
  }
  canvas.onlostpointercapture=()=>{look=null}
  canvas.onwheel=e=>{
    if(!inside)return
    camera.fov=Math.min(95,Math.max(36,camera.fov+e.deltaY*.038))
    camera.updateProjectionMatrix()
    dirty=true
  }
  window.addEventListener('keydown',e=>{
    if(!inside||modal.open||/SELECT|INPUT|TEXTAREA/.test(e.target.tagName)) return
    if(e.code==='Escape')overview()
    else keys.add(e.code)
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>keys.clear())
  for(const el of document.querySelectorAll('[data-key]')){
    el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);keys.add(el.dataset.key)}
    el.onlostpointercapture=()=>keys.delete(el.dataset.key)
  }
  let last=performance.now()
  function tick(now){
    const dt=Math.min(.08,(now-last)/1000)
    last=now
    if(transition){
      const {before,after,start}=transition
      const factor=Math.min(1,Math.max(0,(now-start)/540))
      const k=factor*factor*(3-2*factor)
      camera.position.lerpVectors(before.position,after.position,k)
      camera.quaternion.slerpQuaternions(before.quaternion,after.quaternion,k)
      camera.fov=before.fov+(after.fov-before.fov)*k
      camera.updateProjectionMatrix()
      dirty=true
      if(factor===1)transition=null
    }
    if(inside&&keys.size&&!modal.open){
      const down=(a,b)=>Number(keys.has(a)||keys.has(b))
      const x=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')
      const z=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')
      const v=new T.Vector3(Math.cos(yaw)*x-Math.sin(yaw)*z,down('KeyE')-down('KeyQ'),-Math.sin(yaw)*x-Math.cos(yaw)*z)
      camera.position.addScaledVector(v.normalize(),dt*1.8)
      dirty=true
    }
    if(dirty){renderer.render(scene,camera);dirty=false}
    requestAnimationFrame(tick)
  }
  overview(false)
  if(pendingLocation) locate(pendingLocation)
  tick(last)
  $('#loading').hidden=true
}
let started=false
function ensureModel(){
  if(started)return
  started=true
  startModel().catch(error=>{
    console.error(error)
    $('#loading').innerHTML='Не удалось открыть 3D. Проверьте WebGL 2 или откройте галерею.'
    $('#loading').style.zIndex='1'
    $('#loading').style.pointerEvents='none'
    $('.model-ui').style.zIndex='2'
  })
}
const wide=matchMedia('(min-width:761px)')
if(wide.matches||current==='model')ensureModel()
wide.addEventListener('change',e=>{if(e.matches)ensureModel()})
window.addEventListener('model-open',ensureModel)
