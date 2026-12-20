// The dock is painted in one optical pass. Native buttons remain the input and accessibility layer.
(function(){
 const vertex=`#version 300 es
 out vec2 uv;
 void main(){
   vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
   uv=vec2(p.x,1.-p.y);
   gl_Position=vec4(p*2.-1.,0.,1.);
 }`
 const fragment=`#version 300 es
 precision highp float;
 in vec2 uv;
 out vec4 pixel;
 uniform sampler2D page,ink;
 uniform vec2 size,light;
 uniform float bar,cell,x,tail,contact,joinAmount,night,density,dockInk;
 float capsule(vec2 p,float width,float height){
   p.x-=clamp(p.x,-max(width-height,0.)*.5,max(width-height,0.)*.5);
   return length(p)-height*.5;
 }
 float unionSoft(float a,float b,float k){
   float t=max(k-abs(a-b),0.)/k;
   return min(a,b)-t*t*k*.25;
 }
 float lens(vec2 p,float h){
   float travel=min(abs(x-tail),cell*.79);
   float lift=contact+.53*travel/cell;
   float w=cell+lift*6.+travel*.19;
   float thick=min(w,h-10.+lift*12.-travel*.065);
   float a=capsule(p-vec2(x,0.),w,thick);
   float b=capsule(p-vec2(x+clamp(tail-x,-cell*.8,cell*.8),0.),w*.83,thick*.69);
   return unionSoft(a,b,11.);
 }
 float shell(vec2 p,float h){
   float pill=capsule(p-vec2(8.+bar*.5,0.),bar,h);
   float button=length(p-vec2(size.x-8.-h*.5,0.))-h*.5+2.;
   if(bar>size.x-h-15.)return pill;
   return unionSoft(pill,button,1.+30.*joinAmount);
 }
 vec2 normalAt(vec2 p,float h,bool inner){
   vec2 r=vec2(.45,0.);
   if(inner)return normalize(vec2(lens(p+r,h)-lens(p-r,h),lens(p+r.yx,h)-lens(p-r.yx,h))+.00001);
   return normalize(vec2(shell(p+r,h)-shell(p-r,h),shell(p+r.yx,h)-shell(p-r.yx,h))+.00001);
 }
 // Treat the bevel as a rounded cross-section with a glass-to-air index of 1.48.
 vec2 bend(float sd,vec2 normal,float bevel,float thickness){
   float s=pow(clamp(1.+sd/bevel,0.,.999),1.25);
   vec3 N=vec3(normal*s,sqrt(max(.0,1.-s*s)));
   vec3 T=refract(vec3(0.,0.,-1.),N,1./1.48);
   return T.xy*thickness/max(.15,-T.z);
 }
 float glint(float d,vec2 n,float w){
   vec2 lamp=normalize(vec2(-.54,-1.)+light*.69);
   float v=dot(n,lamp);
   float shine=pow(abs(v),6.)+pow(max(.0,v),16.)*.68;
   return exp(-abs(d+1.)*1.52)*(.21+.74*shine)+.17*exp(-abs(d+2.6)/w)*shine;
 }
 vec3 samplePage(vec2 q,float blur){
   vec2 u=q/size;
   vec2 s=vec2(blur)/size;
   float level=log2(1.+density*blur*.76);
   vec3 c=textureLod(page,u,level).rgb*2.;
   c+=textureLod(page,u+s*vec2(.86,.5),level).rgb;
   c+=textureLod(page,u-s*vec2(.86,.5),level).rgb;
   c+=textureLod(page,u+s*vec2(-.5,.86),level).rgb;
   c+=textureLod(page,u-s*vec2(-.5,.86),level).rgb;
   return c/6.;
 }
 void main(){
  vec2 q=uv*size;
  vec2 p=q-vec2(0.,size.y*.5);
  float h=size.y-16.;
  float shellD=shell(p,h);
  float lensD=lens(p,h);
  float lensMask=(1.-smoothstep(-.55,.55,lensD));
  float d=unionSoft(shellD,lensD,2.+contact*2.);
  if(d>.75){pixel=vec4(0.);return;}
  bool fab=p.x>8.+bar+4.;
  vec2 ns=normalAt(p,h,false),nl=normalAt(p,h,true);
  vec2 ray=bend(shellD,ns,10.,15.);
  vec2 probe=bend(lensD,nl,9.+contact*3.,6.+contact*8.)*lensMask;
  vec2 sampleAt=q+ray+probe;
  float edge=smoothstep(-9.,0.,shellD);
  vec3 bg=samplePage(sampleAt,mix(8.5,3.8,edge));
  float lum=dot(bg,vec3(.2126,.7152,.0722));
  float protect=mix(1.-lum,lum,night);
  vec3 base=mix(vec3(.995,.998,1.),vec3(.117,.129,.15),night);
  vec3 c=mix(bg,base,(.56+.23*protect)-edge*.11);
  c+=mix(.024,-.01,night);
  c-=.075*exp(-abs(shellD+2.2)*.49);
  c+=glint(shellD,ns,3.8)*mix(.23,.41,night);
  float tint=smoothstep(8.+bar,8.+bar+10.,p.x);
  c=mix(c,mix(vec3(1.,.84,.12),vec3(1.,.93,.48),.38-.36*p.y/h)+.09*(bg-.5),tint*.97);
  c+=tint*vec3(.23,.35,.32)*glint(shellD,ns,3.);
  vec3 pool=mix(vec3(.82,.872,.94),vec3(.34,.38,.43),night);
  vec3 surface=mix(c,pool,.55-.26*contact);
  surface-=.063*exp(-abs(lensD+2.7)*.53);
  surface+=glint(lensD,nl,4.1)*(.35+contact*.38);
  surface+=vec3(.025,.025,.03)*contact;
  c=mix(c,surface,lensMask);
  c-=.06*exp(-abs(lensD-1.)*.56)*(1.-lensMask);
  // A second source plane holds the actual tab glyphs, below the moving meniscus.
  // Roll the glyphs over the curved rim without cutting the strokes at its edge.
  float rim=1.-smoothstep(0.,10.,abs(lensD));
  vec2 glyphAt=q+mix(probe*(.34+.16*contact)*mix(1.,.42,smoothstep(4.,15.,p.y)),-nl*rim*(1.45+contact*1.15),dockInk);
  glyphAt-=vec2(p.x-x,p.y)*(.016+.085*contact)*mix(lensMask,.54*(1.-smoothstep(-10.,1.,lensD)),dockInk);
  float a=texture(ink,glyphAt/size).a;
  vec3 text=mix(vec3(.09,.104,.126),vec3(.963,.966,.985),night);
  vec3 accent=mix(vec3(.012,.378,.87),vec3(.40,.71,1.),night);
  text=mix(text,accent,lensMask);
  if(fab)text=vec3(1.);
  c=mix(c,text,a);
  float alpha=1.-smoothstep(-.45,.48,d);
  pixel=vec4(clamp(c,0.,1.),alpha);
 }`
 function program(gl){
  const prog=gl.createProgram()
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader)
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
   gl.attachShader(prog,shader)
  }
  gl.linkProgram(prog)
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
  gl.useProgram(prog)
  return prog
 }
 function texture(gl,prog,name,index,levels){
  const buffer=document.createElement('canvas'),ctx=buffer.getContext('2d')
  const tex=gl.createTexture()
  gl.activeTexture(gl.TEXTURE0+index);gl.bindTexture(gl.TEXTURE_2D,tex)
  gl.uniform1i(gl.getUniformLocation(prog,name),index)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,levels?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  let allocated=false
  return {ctx,resize(w,h,dpr){
   allocated=false
   buffer.width=w;buffer.height=h;ctx.setTransform(dpr,0,0,dpr,0,0)
  },upload(){
   gl.activeTexture(gl.TEXTURE0+index)
   gl.bindTexture(gl.TEXTURE_2D,tex)
   if(allocated)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,buffer)
   else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,buffer);allocated=true}
   if(levels)gl.generateMipmap(gl.TEXTURE_2D)
  }}
 }
 let iconFont=''
 function drawGlyph(ctx,node,inked,filled){
  const offset=inked?parseFloat(getComputedStyle(node).strokeDashoffset):0
  if(offset>0&&offset<=1){const length=node.glassLength??=node.getTotalLength();ctx.setLineDash([length,length]);ctx.lineDashOffset=length*offset}
  else ctx.setLineDash([])
  ctx.globalAlpha=1
  const val=k=>+node.getAttribute(k)
  if(node.tagName==='path'){
    const path=node.glassPath??=new Path2D(node.getAttribute('d'))
    ctx.stroke(path)
    if(node.matches('.fav')){ctx.globalAlpha=inked?parseFloat(getComputedStyle(node).fillOpacity):filled; if(ctx.globalAlpha)ctx.fill(path); ctx.globalAlpha=1}
  }else{
   ctx.beginPath()
   if(node.tagName==='circle')ctx.arc(val('cx'),val('cy'),val('r'),0,Math.PI*2)
   if(node.tagName==='rect')ctx.roundRect(val('x'),val('y'),val('width'),val('height'),val('rx'))
   ctx.stroke()
  }
 }
 function paintIcons(ctx,rect,buttons,fresh){
  ctx.clearRect(0,0,rect.width,rect.height)
  ctx.globalAlpha=1
  ctx.strokeStyle=ctx.fillStyle='#fff'
  if(!iconFont)iconFont='565 10.5px '+(getComputedStyle(document.body).fontFamily||'Manrope,sans-serif')
  const ratio=ctx.canvas.width/rect.width
  for(const btn of buttons){
   if(btn.hidden)continue
   const svg=btn.querySelector('svg')
   if(!svg)continue
   const inked=btn.classList.contains('ink')||btn.classList.contains('fold')||btn.classList.contains('unfill')
   const filled=btn.dataset.page==='mine'&&btn.getAttribute('aria-current')==='page'?1:0
   ctx.lineJoin=ctx.lineCap='round';ctx.lineWidth=btn.matches('.add')?1.95:1.82
   if(inked){
    for(const node of svg.children){
     const ctm=node.getScreenCTM()
     if(!ctm)continue
     ctx.save()
     ctx.setTransform(ratio*ctm.a,ratio*ctm.b,ratio*ctm.c,ratio*ctm.d,ratio*(ctm.e-rect.left),ratio*(ctm.f-rect.top))
     drawGlyph(ctx,node,true,filled)
     ctx.restore()
    }
   }else{
    if(fresh||!svg.glassBox){
     const s=svg.getBoundingClientRect()
     svg.glassBox={l:s.left-rect.left,t:s.top-rect.top,sx:s.width/24,sy:s.height/24}
    }
    const s=svg.glassBox
    ctx.save();ctx.translate(s.l,s.t);ctx.scale(s.sx,s.sy)
    for(const node of svg.children)drawGlyph(ctx,node,false,filled)
    ctx.restore()
   }
   const caption=btn.querySelector('span')
   if(caption){
    if(fresh||!caption.glassBox){
     const t=caption.getBoundingClientRect()
     caption.glassBox={x:t.left+t.width/2-rect.left,y:t.top+t.height/2-rect.top+.45}
    }
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.font=iconFont
    ctx.fillText(caption.textContent,caption.glassBox.x,caption.glassBox.y)
   }
  }
 }
 const under=document.createElement('canvas')
 window.captureGlass=img=>{
   if(document.body.dataset.tab!=='model'||!window.liquid)return
   const frame=img.getBoundingClientRect(),r=document.querySelector('#optics').getBoundingClientRect()
   if(!frame.width||!r.width)return
   const fx=img.width/frame.width,fy=img.height/frame.height
   if(under.width!==Math.round(r.width)||under.height!==Math.round(r.height)){under.width=Math.round(r.width);under.height=Math.round(r.height)}
   under.getContext('2d').drawImage(img,(r.x-frame.x)*fx,(r.y-frame.y)*fy,r.width*fx,r.height*fy,0,0,r.width,r.height)
   window.liquid.refresh()
 }
 // Replay only the portion of visible rows below the dock, without capturing the document.
 function paintUnder(ctx,rect){
  const theme=document.documentElement.dataset.theme||''
  if(paintUnder.theme!==theme||!paintUnder.fill){
   paintUnder.fill=getComputedStyle(document.body).backgroundColor||'#f7f7f5'
   paintUnder.styles=new WeakMap();paintUnder.theme=theme
  }
  ctx.fillStyle=paintUnder.fill
  ctx.fillRect(0,0,rect.width,rect.height)
  if(document.body.dataset.tab==='model'){
   if(under.width){ctx.drawImage(under,0,0,rect.width,rect.height);return}
   const img=document.querySelector('#scene.ready > canvas')
   if(!img||!img.width)return
   const frame=img.getBoundingClientRect()
   if(!frame.width)return
   const fx=img.width/frame.width,fy=img.height/frame.height
   ctx.drawImage(img,(rect.x-frame.x)*fx,(rect.y-frame.y)*fy,rect.width*fx,rect.height*fy,0,0,rect.width,rect.height)
   return
  }
  const list=document.querySelector('#results')
  if(!list||list.offsetHeight===0)return
  ctx.globalAlpha=.65
  const rows=list.children
  const styleCache=paintUnder.styles||(paintUnder.styles=new WeakMap())
  // Only measure rows that can intersect the lens, even on a long scrolled list.
  let lo=0,hi=rows.length
  while(lo<hi){
   const mid=(lo+hi)>>1
   if(rows[mid].getBoundingClientRect().bottom<rect.top)lo=mid+1
   else hi=mid
  }
  for(let i=lo;i<rows.length;i++){
   const el=rows[i]
   const box=el.getBoundingClientRect()
   if(box.top>rect.bottom)break
   if(box.bottom<rect.top)continue
   const img=el.querySelector('img')
   if(img&&img.complete&&img.naturalWidth){
    const r=img.getBoundingClientRect(),x=r.left-rect.left,y=r.top-rect.top
    const scale=Math.max(r.width/img.naturalWidth,r.height/img.naturalHeight)
    ctx.save();ctx.beginPath();ctx.roundRect(x,y,r.width,r.height,14);ctx.clip()
    ctx.drawImage(img,x+(r.width-img.naturalWidth*scale)/2,y+(r.height-img.naturalHeight*scale)/2,img.naturalWidth*scale,img.naturalHeight*scale)
    ctx.restore()
   }
   for(const item of el.querySelectorAll('b,small,.state,.votes,span.initial,.source')){
    const r=item.getBoundingClientRect()
    let st=styleCache.get(item)
    if(!st){const css=getComputedStyle(item);st={font:css.fontWeight+' '+css.fontSize+' '+css.fontFamily,color:css.color};styleCache.set(item,st)}
    ctx.font=st.font
    ctx.fillStyle=st.color;ctx.textBaseline='middle'
    ctx.fillText(item.textContent,r.left-rect.left,r.top+r.height/2-rect.top,r.width)
   }
  }
  ctx.globalAlpha=1
 }
 window.makeLens=gl=>{
  const prog=program(gl)
  const loc=Object.fromEntries(['size','light','bar','cell','x','tail','contact','joinAmount','density','night'].map(k=>[k,gl.getUniformLocation(prog,k)]))
  const bg=texture(gl,prog,'page',0,true),ink=texture(gl,prog,'ink',1,false)
  return {bg,ink,loc}
 }
 function init(){
  const dock=document.querySelector('footer nav'),nav=dock,buttons=[...nav.querySelectorAll('button')]
  const add=document.querySelector('#add')
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  const solid=matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)')
  const canvas=document.createElement('canvas');canvas.id='optics';canvas.setAttribute('aria-hidden','true')
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:false,depth:false,powerPreference:'low-power'})
  if(!gl||!CanvasRenderingContext2D.prototype.roundRect)return
  const prog=program(gl)
  const loc=Object.fromEntries(['size','light','bar','cell','x','tail','contact','joinAmount','density','night'].map(k=>[k,gl.getUniformLocation(prog,k)]))
  const bg=texture(gl,prog,'page',0,true),ink=texture(gl,prog,'ink',1,false)
  gl.uniform1f(gl.getUniformLocation(prog,'dockInk'),1)
  dock.prepend(canvas)
  let iconsChanging=false,iconTimer
  nav.addEventListener('animationstart',()=>{
   iconsChanging=true
   clearTimeout(iconTimer)
   iconTimer=setTimeout(()=>{iconsChanging=false;refresh()},540)
   wake()
  })
  const initial=Math.max(0,buttons.findIndex(b=>b.hasAttribute('aria-current')))
  let scrolling=false,active=initial,frame=0,last=0,dirty=true,rect,cell,width,dpr,hold=null,lightX=-.15,lightY=0
  const spring=(x=0)=>({x,v:0,goal:x})
  const cursor=spring(initial),tail=spring(initial),pressure=spring(),merge=spring()
  function tick(s,rate,damping,dt){
   if(motion.matches){s.x=s.goal;s.v=0;return false}
   for(let i=0;i<4;i++){
    s.v+=((s.goal-s.x)*rate-s.v*damping)*dt/4
    s.x+=s.v*dt/4
   }
   if(Math.abs(s.v)<.002&&Math.abs(s.goal-s.x)<.0008){s.x=s.goal;s.v=0;return false}
   return true
  }
  function draw(now){
   frame=0
   if(solid.matches||gl.isContextLost()){dock.classList.remove('live');return}
   const dt=last?Math.min(.036,(now-last)/1000):1/60;last=now
   const a=tick(cursor,hold?520:365,hold?32:26,dt)
   tail.goal=cursor.x
   const b=tick(tail,285,29,dt),c=tick(pressure,390,30,dt),m=tick(merge,460,32,dt)
   if(dirty){
    const join=!add.hidden&&add.offsetWidth<70
    canvas.style.width=join?(add.offsetLeft+add.offsetWidth-nav.offsetLeft+16)+'px':'calc(100% + 16px)'
    rect=canvas.getBoundingClientRect()
    if(!rect.width)return
    width=nav.offsetWidth;cell=(width-8)/4
    dpr=Math.max(1.25,Math.min(devicePixelRatio,2))
    const w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr)
    if(canvas.width!==w||canvas.height!==h){
     canvas.width=w;canvas.height=h
     gl.viewport(0,0,w,h);bg.resize(w,h,dpr);ink.resize(w,h,dpr)
    }

    gl.uniform2f(loc.size,rect.width,rect.height)
    gl.uniform1f(loc.bar,width);gl.uniform1f(loc.cell,cell)
    gl.uniform1f(loc.density,dpr)
    gl.uniform1f(loc.night,document.documentElement.dataset.theme==='night'?1:0)
   }
   // Measure in the moving footer's coordinate space, including desktop transitions.
   const moving=!motion.matches && (hold || a || b || c)
   const refract=!!moving && cell>0
   if(dirty || refract!==dock.classList.contains('bending') || (refract&&iconsChanging)){
    if(refract)paintIcons(ink.ctx,rect,buttons,dirty||iconsChanging)
    else ink.ctx.clearRect(0,0,rect.width,rect.height)
    ink.upload()
   }
   if(dirty||scrolling){paintUnder(bg.ctx,rect);bg.upload();scrolling=false}
   dirty=false
   gl.uniform1f(loc.x,12+cell*(cursor.x+.5))
   gl.uniform1f(loc.tail,12+cell*(tail.x+.5))
   gl.uniform1f(loc.contact,Math.min(1,Math.max(0,pressure.x)+Math.abs(cursor.v)*.05))
   gl.uniform1f(loc.joinAmount,merge.x)
   gl.uniform2f(loc.light,lightX,lightY)
   gl.drawArrays(gl.TRIANGLES,0,3)
   dock.classList.add('live')
   dock.classList.toggle('bending',refract)
   if(a||b||c||m||(refract&&iconsChanging))wake()
   else last=0
  }
  function wake(){
   if(!frame)frame=requestAnimationFrame(draw)
  }
  function refresh(){dirty=true;wake()}
  function select(index){
   if(active===index&&!hold)return
   active=index
   if(!hold)cursor.goal=index
   refresh(motion.matches?0:650)
  }
  function pointer(e){
   const r=dock.getBoundingClientRect()
   lightX=(e.clientX-r.left)/r.width*2-1;lightY=(e.clientY-r.top)/r.height*2-1
   wake()
  }
  const position=e=>Math.min(3,Math.max(0,(e.clientX-nav.getBoundingClientRect().left-5)/cell-.5))
  nav.addEventListener('pointerdown',e=>{
   if(solid.matches||gl.isContextLost())return
   const btn=e.target.closest('button')
   if(!btn||hold||!cell||e.button!==0)return
   swallow=false;hold={id:e.pointerId,x:e.clientX,drag:false,btn}
   btn.setPointerCapture(e.pointerId)
   pressure.goal=1;cursor.goal=buttons.indexOf(btn)
   refresh(350);pointer(e)
  })
  let swallow=false
  nav.addEventListener('pointermove',e=>{
   if(!hold||e.pointerId!==hold.id)return
   if(Math.abs(e.clientX-hold.x)>6)hold.drag=true
   if(hold.drag){
    const raw=(e.clientX-nav.getBoundingClientRect().left-5)/cell-.5
    const edge=position(e)
    cursor.goal=edge+Math.tanh((raw-edge)*1.7)*.115
    merge.goal=!add.hidden&&cursor.goal>2.91?1:0
   }
   pointer(e)
  })
  function end(e){
   if(!hold||e.pointerId!==hold.id)return
   const drag=hold.drag;hold=null;pressure.goal=merge.goal=0
   if(e.type==='pointerup'&&drag){
    const i=Math.round(position(e))
    swallow=true;setTimeout(()=>swallow=false,350)
    if(i!==active)buttons[i].click()
   }
   cursor.goal=active;refresh(650)
  }
  nav.addEventListener('click',e=>{if(swallow&&e.isTrusted&&e.detail){e.stopImmediatePropagation();swallow=false}},true)
  nav.addEventListener('pointerup',end)
  nav.addEventListener('pointercancel',end)
  nav.addEventListener('lostpointercapture',end)
  add.onpointerdown=e=>{merge.goal=1;pointer(e)}
  add.onpointerup=add.onpointerleave=add.onpointercancel=()=>{merge.goal=0;wake()}
  dock.addEventListener('pointermove',e=>{if(!hold&&!motion.matches)pointer(e)})
  document.addEventListener('scroll',e=>{if(e.target.id==='results'){scrolling=true;wake()}},true)
  document.addEventListener('load',e=>{if(e.target.matches?.('#results img')){scrolling=true;wake()}},true)
  nav.addEventListener('transitionend',e=>{if(e.target===nav)refresh()})
  dock.parentElement.addEventListener('transitionend',e=>{if(e.target===dock.parentElement)refresh()})
  new ResizeObserver(()=>refresh()).observe(dock)
  new ResizeObserver(()=>refresh()).observe(add)
  new MutationObserver(()=>refresh()).observe(add,{attributes:true,attributeFilter:['hidden']})
  document.fonts.ready.then(()=>refresh())
  solid.addEventListener('change',()=>refresh())
  canvas.addEventListener('webglcontextlost',()=>dock.classList.remove('live','bending'))
  window.liquid={select,refresh};refresh()
 }
 window.addEventListener('DOMContentLoaded',()=>{try{init()}catch(e){console.warn('Системная навигация',e)}})
})()

// Small floating controls sample the aerial asset directly. A filter on the copy
// also works in engines that restrict SVG in backdrop-filter.
;(()=>{
 const ns='http://www.w3.org/2000/svg'
 let defs,raf=0
 const maps=new Map()
 const svg=(tag,attrs,parent)=>{
  const el=document.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
  parent.append(el)
  return el
 }
 function bevel(w,h){
  const key=w+'-'+h
  if(maps.has(key))return maps.get(key)
  const id='rim-'+key
  const b=document.createElement('canvas')
  b.width=w*2;b.height=h*2
  const ctx=b.getContext('2d')
  const map=ctx.createImageData(b.width,b.height)
  for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++){
   const dx=x-Math.max(h,Math.min(w*2-h,x)),dy=y-h
   const r=Math.max(.001,Math.hypot(dx,dy))
   const slope=Math.pow(Math.max(0,Math.min(.999,1-(h-r)/17)),1.28)
   const shift=9*Math.tan(Math.asin(slope)-Math.asin(slope/1.49))
   const i=(y*b.width+x)*4
   map.data[i]=128-10*shift*dx/r;map.data[i+1]=128-10*shift*dy/r
   map.data[i+2]=128;map.data[i+3]=255
  }
  ctx.putImageData(map,0,0)
  const filter=svg('filter',{id,x:'0%',y:'0%',width:'100%',height:'100%','color-interpolation-filters':'sRGB'},defs)
  svg('feGaussianBlur',{in:'SourceGraphic',stdDeviation:'1.0',result:'soft'},filter)
  svg('feImage',{href:b.toDataURL(),width:'100%',height:'100%',preserveAspectRatio:'none',result:'field'},filter)
  svg('feDisplacementMap',{in:'soft',in2:'field',scale:'25.5',xChannelSelector:'R',yChannelSelector:'G'},filter)
  maps.set(key,'url(#'+id+')')
  return maps.get(key)
 }
 function update(){
  raf=0
  if(!defs)return
  const img=document.querySelector('#scene > canvas')
  if(!img||document.body.dataset.tab!=='model')return
  const frame=img.getBoundingClientRect()
  for(const el of document.querySelectorAll('#floors,.controls,.tour')){
   if(!el.offsetWidth)continue
   if(el.id==='bell'&&(document.body.classList.contains('expanded')||matchMedia('(min-width:820px) and (min-height:470px)').matches))continue
   const r=el.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight
   if(r.bottom<frame.top||r.top>frame.bottom)continue
   let c=el.querySelector('canvas')
   if(!c){
    c=document.createElement('canvas');c.className='refraction';c.setAttribute('aria-hidden','true')
    el.prepend(c)
   }
   if(c.width!==w*2||c.height!==h*2){
    c.width=w*2;c.height=h*2;c.style.filter=bevel(w,h)
   }
   const ctx=c.getContext('2d')
   ctx.clearRect(0,0,c.width,c.height)
   const fx=img.width/frame.width,fy=img.height/frame.height
   const y=Math.min(img.height-h*fy,Math.max(0,(r.top-frame.top)*fy))
   ctx.drawImage(img,(r.left-frame.left)*fx,y,w*fx,h*fy,0,0,w*2,h*2)
   el.classList.add('sampled')
  }
 }
 function paint(){if(!raf)raf=requestAnimationFrame(update)}
 addEventListener('DOMContentLoaded',()=>{
  if(matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)').matches)return
  defs=svg('defs',{},svg('svg',{width:0,height:0,'aria-hidden':'true',style:'position:absolute;pointer-events:none'},document.body))
  window.paintControls=paint
  document.addEventListener('pointermove',e=>{
   const el=e.target.closest?.('#bell, #tools button, #spatial button, #search, .close')
   if(!el||matchMedia('(prefers-reduced-motion: reduce)').matches)return
   const r=el.getBoundingClientRect()
   el.style.setProperty('--shine',Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)*180/Math.PI+90+'deg')
  })
  paint()
 })
})()
