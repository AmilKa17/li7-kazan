(()=>{
let canvas,gl,ink,bg,loc,frame,host,observer,x=0,v=0,tail=0,last=0,light=0,press=0
function target(){return [...host.querySelectorAll('button')].findIndex(b=>b.getAttribute('aria-pressed')==='true')}
function draw(t){
 frame=0
 if(!host?.isConnected||!host.clientWidth||gl.isContextLost())return
 const dt=Math.min(.033,(t-last)/1000||.016),goal=host.dragSlot??target()
 last=t
 if(host.dragSlot!=null){x=goal;v=0;tail=reducedMotion.matches?x:tail+(x-tail)*Math.min(1,dt*17)}
 else if(reducedMotion.matches)x=tail=goal
 else for(let i=0;i<4;i++){v+=((goal-x)*470-34*v)*dt/4;x+=v*dt/4;tail+=(x-tail)*dt*4}
 const w=host.clientWidth+16,h=host.clientHeight+16,c=(w-24)/3,night=document.documentElement.dataset.theme==='night'
 if(canvas.width!==2*w||canvas.height!==2*h){
  canvas.width=w*2;canvas.height=h*2;gl.viewport(0,0,w*2,h*2)
  bg.resize(w*2,h*2,2);ink.resize(w*2,h*2,2)
  draw.stamp=''
 }
 const stamp=w+'x'+h+'|'+(night?'n':'l')+'|'+[...host.querySelectorAll('button')].map(b=>b.textContent).join('|')
 if(draw.stamp!==stamp){
  const ctx=ink.ctx
  ctx.clearRect(0,0,w,h);ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='650 13px '+(draw.font||(draw.font=getComputedStyle(host).fontFamily))
  host.querySelectorAll('button').forEach((b,i)=>ctx.fillText(b.textContent,12+c*(i+.5),h/2,c-4))
  ink.upload()
  bg.ctx.fillStyle=getComputedStyle(document.body).backgroundColor;bg.ctx.fillRect(0,0,w,h);bg.upload()
  draw.stamp=stamp
 }
 gl.uniform2f(loc.size,w,h);gl.uniform2f(loc.light,light,-.3)
 for(const [k,val] of Object.entries({density:2,night:+night,bar:w-16,cell:c,x:12+c*(x+.5),tail:12+c*(tail+.5),contact:Math.min(1,press+Math.abs(v)*.045),joinAmount:0}))gl.uniform1f(loc[k],val)
 gl.drawArrays(gl.TRIANGLES,0,3);host.classList.add('optical')
 if(!reducedMotion.matches&&Math.abs(goal-x)+Math.abs(v)+Math.abs(x-tail)>.001)wake()
}
function wake(){if(!frame)frame=requestAnimationFrame(draw)}
function boot(){
 if(canvas||!window.makeLens||matchMedia('(forced-colors:active), (prefers-reduced-transparency:reduce)').matches)return
 canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true')
 gl=canvas.getContext('webgl2',{premultipliedAlpha:false,antialias:false})
 if(!gl)return
 ;({ink,bg,loc}=makeLens(gl))
 canvas.onwebglcontextlost=()=>host?.classList.remove('optical')
 observer=new ResizeObserver(wake)
}
window.themeLens=el=>{
 if(!el||!window.makeLens||matchMedia('(forced-colors:active), (prefers-reduced-transparency:reduce)').matches)return
 if(host===el)return wake()
 try{
 boot()
 if(!gl||!observer)return
 observer.disconnect();host=el;host.prepend(canvas);observer.observe(host)
 v=press=0;x=tail=target()
 host.onpointermove=e=>{light=(e.clientX-host.getBoundingClientRect().left)/host.clientWidth*2-1;wake()}
 host.onpointerdown=()=>{press=.8;wake()}
 host.onpointercancel=host.onpointerup=()=>{press=0;wake()}
 wake()
 }catch{el.classList.remove('optical')}
}
window.themeLens.warm=()=>{try{boot()}catch{}}
})()
