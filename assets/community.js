(()=>{
const ideas=['Добавить розетки в читальном зале','Поставить питьевой фонтанчик у спортзала','Установить скамейки во дворе']
const qrRoom=Number(new URLSearchParams(location.search).get('room'))
let opened=false
function openRoom(){
 if(!opened&&user&&role<2&&Number.isInteger(qrRoom)&&rooms[qrRoom-1]){
 opened=true;selectedBuilding=0;create('',qrRoom)
 }
}
window.addEventListener('tickets-changed',openRoom)
window.addEventListener('DOMContentLoaded',openRoom)
function roomLink(id){
 const url=new URL(location.protocol==='file:'?'https://nash-licey-kzn7-files.cometsheep128.chatgpt.site/li7/':location.href)
 url.hash='';url.search='?room='+id
 return url.href
}
function qr(){
 sheet('QR-коды помещений',scanRoomButton()+'<label>Помещение<select id="qrroom">'+rooms.map(([n],i)=>option(i+1,n,1)).join('')+'</select></label><div id="qrshow"></div>')
 const sel=$('#qrroom')
 sel.onchange=()=>{
 const url=roomLink(sel.value),code=qrcode(0,'M')
 code.addData(url);code.make()
 const img=code.createDataURL(8,32)
 $('#qrshow').innerHTML='<img width="224" height="224" alt="QR-код помещения" src="'+img+'"><b>'+text(rooms[sel.value-1][0])+'</b><a class="primary" download="LI7-'+sel.value+'.gif" href="'+img+'">Скачать QR-код</a><a href="'+text(url)+'">Открыть заявку для этого места</a>'
 }
 sel.onchange()
}
function heat(){
 const groups=new Map()
 for(const t of tickets.filter(t=>t.state<2)){
 const name=locationName(t),k=t.room?('r'+t.room):name.toLowerCase().trim()
 if(!groups.has(k))groups.set(k,{label:t.room?rooms[t.room-1][0]:name,items:[],room:t.room})
 groups.get(k).items.push(t)
 }
 const sorted=[...groups.values()].sort((a,b)=>b.items.length-a.items.length)
 sheet('Карта проблем','<p>Открытые заявки по помещениям</p><div id="heat">'+sorted.map(({label,items},i)=>'<button data-zone="'+i+'" style="--heat:'+items.length/sorted[0].items.length+'"><span>'+text(label)+'</span><b>'+items.length+'</b></button>').join('')+'</div>'+(sorted.length?'':'<p>Все заявки закрыты</p>'))
 $('#heat').onclick=e=>{
 const zone=sorted[e.target.closest('button')?.dataset.zone]
 if(!zone)return
 sheet(zone.label,(zone.room?'<button class="primary" data-locate="'+zone.items[0].id+'">Посмотреть в 3D</button>':'')+rows(zone.items))
 }
}
async function vote(){
 sheet('Улучшения лицея','<div id="poll">Загрузка…</div>')
 const box=$('#poll')
 async function show(id){
 const list=await api('/ideas',id==null?undefined:{id})
 if(!box.isConnected)return
 box.innerHTML=ideas.map((idea,i)=>'<button class="row" data-vote="'+i+'" aria-pressed="'+!!list[i].mine+'" '+(role>1?'disabled':'')+'><span>'+idea+'</span>'+icon(list[i].mine?'check':'heart',21)+' '+list[i].count+'</button>').join('')
 }
 box.onclick=async e=>{
 const btn=e.target.closest('[data-vote]')
 if(!btn||btn.disabled)return
 btn.disabled=true
 try{await show(+btn.dataset.vote)}catch(err){btn.disabled=false;toast(err.message)}
 }
 await show()
}
document.addEventListener('click',e=>{
 const key=e.target.closest('[data-community]')?.dataset.community
 if(key)Promise.resolve(({qr,heat,vote})[key]()).catch(err=>toast(err.message))
})
let model
const cache=new Map()
function script(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='assets/'+src+'.js';s.onload=resolve;s.onerror=reject;document.head.append(s)})}
async function load(){
 await Promise.all([script('tf.min'),script('vision')])
 await tf.setBackend('cpu')
 const {bytes,weightSpecs,modelTopology}=liNet
 const data=Uint8Array.from(atob(bytes),x=>x.charCodeAt(0))
 const net=await tf.loadLayersModel(tf.io.fromMemory({modelTopology,weightSpecs,weightData:data.buffer}))
 return tf.model({inputs:net.inputs,outputs:net.getLayer('conv_pw_13_relu').output})
}
let worker, refs, serial=0, fallback=false
const pending=new Map(), photos=new WeakMap()
function stopWorker(){
 worker?.terminate()
 worker=null
 fallback=true
 for(const task of pending.values())task.reject(Error('Worker stopped'))
 pending.clear()
}
async function calculate(src){
 if(refs?.[src])return refs[src].v
 if(!fallback && location.protocol!=='file:' && window.Worker && window.createImageBitmap && window.OffscreenCanvas){
   try {
    if(!worker){
     worker=new Worker('assets/vision-worker.js')
     worker.onerror=worker.onmessageerror=stopWorker
     worker.onmessage=({data})=>{
      if(data.refs){refs=data.refs;return}
      const job=pending.get(data.id)
      pending.delete(data.id)
      if(data.error)job?.reject(Error('Image'))
      else job?.resolve(data.vector)
     }
    }
    const id=++serial
    return await new Promise((resolve,reject)=>{
     pending.set(id,{resolve,reject})
     worker.postMessage({id,src:new URL(src,document.baseURI).href})
    })
   }catch(e){if(worker)throw e;fallback=true}
 }
 const v=await localVector(src)
 refs=liNet.refs
 return v
}
function vector(src){
 if(refs?.[src])return Promise.resolve(refs[src].v)
 if(!cache.has(src)){
  if(cache.size>=128)cache.delete(cache.keys().next().value)
  cache.set(src,calculate(src).catch(err=>{cache.delete(src);throw err}))
 }
 return cache.get(src)
}
function photoVector(file){
 if(!photos.has(file)){
  const url=URL.createObjectURL(file)
  photos.set(file,calculate(url).catch(err=>{photos.delete(file);throw err}).finally(()=>URL.revokeObjectURL(url)))
 }
 return photos.get(file)
}
async function localVector(src){
 const net=await (model??=load())
 if(liNet.refs[src])return liNet.refs[src].v
 const image=new Image();image.src=src
 await image.decode()
 const canvas=document.createElement('canvas');canvas.width=canvas.height=224
 canvas.getContext('2d').drawImage(image,0,0,224,224)
 const v=tf.tidy(()=>{const z=net.predict(tf.browser.fromPixels(canvas).toFloat().div(127.5).sub(1).expandDims()).mean([1,2]);return Array.from(z.div(z.norm().maximum(.0001)).dataSync())})
 return v
}
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
const words=s=>new Set(s.toLowerCase().replace(/ё/g,'е').split(/[^а-яa-z0-9]+/).filter(w=>w.length>=3).map(w=>w.slice(0,5)))
function overlap(a,b){return 2*[...a].filter(w=>b.has(w)).length/Math.max(1,a.size+b.size)}
// Nearest labelled examples, weighted by inverse document frequency.
function classify(tokens){
 const examples=tickets.map(t=>({cat:t.cat,terms:words(t.title)}))
 const df=new Map();for(const e of examples)for(const w of e.terms)df.set(w,(df.get(w)||0)+1)
 const weight=w=>1+Math.log((examples.length+1)/(1+(df.get(w)||0)))
 const norm=set=>Math.sqrt([...set].reduce((a,w)=>a+weight(w)**2,0))||1
 const scores={}
 for(const e of examples){
 const similarity=[...tokens].filter(w=>e.terms.has(w)).reduce((a,w)=>a+weight(w)**2,0)/(norm(tokens)*norm(e.terms))
 scores[e.cat]=Math.max(scores[e.cat]||0,similarity)
 }
 return Object.entries(scores).sort((a,b)=>b[1]-a[1])[0]
}
const lex={light:/ламп|свет|освещ|люстр|светиль/,wifi:/интернет|вай.?фай|wi.?fi|роутер|сеть/,desk:/парт|стул|мебел|скамей|стол(?:$|\s|а |ы )|кресл/,leak:/протеч|теч[её]т|кран|раковин|сантех|батаре|капает/,clean:/мусор|убор|гряз|урн|разлит|луж/,locker:/шкаф|окно|ручк|монитор|час[ыо]|розетк|двер/}
window.assist=form=>{
 const el=form.elements,out=form.querySelector('.suggest')
 let manual=!!el.cat.value,timer,seq=0,lastFile,visual
 const run=async()=>{
 if(!form.isConnected)return
 const id=++seq,file=el.photo?.files[0],title=el.title.value.toLowerCase(),tokens=words(title)
 let unavailable=false
 if(file!==lastFile){lastFile=file;visual=null}
 if(file&&!visual&&file.size<=15728640){
 out.textContent='Сравниваем фото…'
 try{const result=await photoVector(file);if(id!==seq)return;visual=result}catch{unavailable=true}
 }
 if(!form.isConnected||id!==seq)return
 let best=0,cat='',matches=[]
 if(tokens.size){
 const [label,confidence]=classify(tokens)||[]
 if(confidence>.48){cat=label;best=confidence}
 }
 for(const [k,re] of Object.entries(lex))if(re.test(title)){cat=k;best=.95;break}
 if(visual)for(const ref of Object.values(refs)){
 const score=dot(visual,ref.v)
 if(score>.57&&score>best&&!(best===.95&&title)){best=score;cat=ref.cat}
 }
 for(const t of tickets){
 const semantic=overlap(tokens,words(t.title))
 if(semantic>.45&&semantic>best){best=semantic;cat=t.cat}
 if(t.state>=2)continue
 const near=t.building===+el.building.value&&t.floor===+(el.floor.value||0)&&(!t.room||!+el.room.value||t.room===+el.room.value)
 let sim=0
 if(visual&&t.image){try{sim=dot(visual,await vector(t.image))}catch{unavailable=true}}
 if(id!==seq||!form.isConnected)return
 if(sim>.92||semantic>.82||near&&(semantic>=.5||sim>.77||sim>.62&&semantic>.25))matches.push({t,score:sim+semantic+(near?.18:0)})
 }
 if(!manual){el.cat.value=cat;updateChoices(form)}
 const match=matches.sort((a,b)=>b.score-a.score)[0]?.t
 out.innerHTML=(unavailable?'Не удалось сравнить часть фото. ':'')+(cat&&!manual?'Предложенная категория · '+categories[cat]:'')+(match?'<details><summary>Возможно, уже есть заявка №'+match.id+'</summary>'+'<div class="similar"><img width="65" height="65" src="'+text(photo(match))+'" alt=""><span>'+text(match.title)+'<br>'+text(locationName(match))+'</span></div>'+'</details>':'')
 }
 const queue=()=>{seq++;clearTimeout(timer);timer=setTimeout(run,320)}
 form.addEventListener('input',queue)
 form.addEventListener('change',e=>{if(e.target===el.cat)manual=true;queue()})
 form.querySelector('.attachment button').addEventListener('click',queue)
 form.addEventListener('submit',e=>{
 if(form.dataset.confirmed)return
 e.preventDefault();e.stopPropagation();clearTimeout(timer)
 if(form.dataset.busy)return
 form.dataset.busy='1'
 const revision=seq+1
 run().then(()=>{
 if(revision!==seq||!form.isConnected||!modal.open)return
 const after=out.querySelector('summary')
 if(after){after.parentNode.open=true;out.scrollIntoView({block:'center'});form.querySelector('.primary').textContent='Отправить отдельную заявку';form.dataset.confirmed='1';return}
 form.dataset.confirmed='1';form.requestSubmit(form.querySelector('.primary'))
 }).catch(()=>toast('Проверьте категорию')).finally(()=>delete form.dataset.busy)
 })
 form.addEventListener('input',()=>{delete form.dataset.confirmed;form.querySelector('.primary').textContent='Отправить в лицей'})
}
})()
