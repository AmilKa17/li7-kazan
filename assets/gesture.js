;(()=>{
 const logo=document.querySelector('.brand')
 let count=0,timer
 logo.addEventListener('click',e=>{
   if(!e.isTrusted&&e.detail===0)return
   e.stopPropagation()
   clearTimeout(timer)
   if(++count===3){
     count=0
     const stamp=new Date(document.querySelector('meta[name=build]').content)
     const fmt=options=>new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',...options}).format(stamp)
     sheet('Наш лицей', '<dl class="build-info"><dt>Версия</dt><dd>11.0.0</dd><dt>Дата сборки</dt><dd>'+fmt({dateStyle:'long'})+'</dd><dt>Время сборки</dt><dd>'+fmt({timeStyle:'medium'})+' · Казань</dd></dl>')
   }else timer=setTimeout(()=>{count=0;if(user&&current!=='home')go('home')},375)
 })
 let drag=null,ignore=false
 const slot=(bar,clientX)=>{
   const r=bar.querySelector('button').getBoundingClientRect()
   return Math.min(2,Math.max(0,(clientX-r.left)/r.width-.5))
 }
 document.addEventListener('pointerdown',e=>{
   const bar=e.target.closest('.themes')
   if(!bar||!e.isPrimary||e.button!==0)return
   ignore=false
   drag={bar,start:e.clientX,id:e.pointerId}
   e.target.closest('button')?.setPointerCapture(e.pointerId)
 },true)
 document.addEventListener('pointermove',e=>{
   if(!drag||e.pointerId!==drag.id)return
   const {bar,start}=drag
   if(!drag.moved&&Math.abs(e.clientX-start)<4)return
   drag.moved=true
   bar.dragSlot=slot(bar,e.clientX)
   bar.style.setProperty('--position',bar.dragSlot)
   bar.classList.add('dragging')
   window.themeLens(bar)
 },true)
 function finish(e){
   if(!drag||drag.id!==e.pointerId)return
   const {bar,moved}=drag
   drag=null
   bar.dragSlot=null
   bar.classList.remove('dragging')
   if(moved&&e.type==='pointerup'){
     ignore=true
     bar.querySelectorAll('button')[Math.round(slot(bar,e.clientX))].click()
   }
   window.themeLens(bar)
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,finish,true)
 document.addEventListener('click',e=>{
   if(ignore&&e.isTrusted&&e.detail&&e.target.closest('.themes')){
     e.preventDefault();e.stopImmediatePropagation();ignore=false
   }
 },true)
})()
