const $ = selector => document.querySelector(selector)
const icons = {
  down: '<path d="m6 9 6 6 6-6"/>',
  album: '<rect x="3" y="4" width="18" height="16" rx="4"/><circle cx="9" cy="10" r="2"/><path d="m4 17 4-3 3 2 5-6 5 6"/>',
  light: '<path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM10 21h4M12 17v-5l-2-2m2 2 2-2"/>',
  wifi: '<path d="M2 8q10-9 20 0M5.5 12q6.5-6 13 0M9 16q3-3 6 0"/><circle cx="12" cy="20" r=".7"/>',
  leak: '<path d="M12 2Q5 10 5 14a7 7 0 0 0 14 0Q19 10 12 2ZM9 14q0 3 3 3"/>',
  desk: '<rect x="2" y="6" width="20" height="4" rx="1.5"/><path d="M5 10v10m14-10v10M5 14h14"/>',
  clean: '<path d="m10 5 2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM18 2v6m-3-3h6"/>',
  locker: '<circle cx="12" cy="12" r="9"/><path d="M8 12h.1m3.9 0h.1m3.9 0h.1"/>',
  eye: '<path d="M2 12Q12-4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  chart: '<path d="M4 4v16h16M9 15v-4m5 4V6m5 9V9"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  bell: '<path d="M4 18h16c-2-2-2-4-2-8a6 6 0 0 0-12 0c0 4 0 6-2 8ZM10 21q2 2 4 0M12 2v2"/>',
  back: '<path d="M20 12H4m7 7-7-7 7-7"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.6"/><path d="m16 16 5 5"/>',
  filter: '<path d="M3 7h5m5 0h8M3 17h8m5 0h5"/><circle cx="10" cy="7" r="2.5"/><circle cx="14" cy="17" r="2.5"/>',
  mine: '<path d="M4 5h16M4 12h13M4 19h10"/>',
  camera: '<path d="M4 6h3l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2Z"/><circle cx="12" cy="13" r="4"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  up: '<path d="m5 14 7-7 7 7"/>',
  arrow: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  heart: '<path d="M12 21C-8 8 7-2 12 7c5-9 20 1 0 14Z"/>',
  pin: '<path d="M19 10q0 5-7 12-7-7-7-12a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/>',
}
const icon = (name, size = 24) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${icons[name].replaceAll('<path ','<path pathLength="1" ').replaceAll('<rect ','<rect pathLength="1" ').replaceAll('<circle ','<circle pathLength="1" ')}</svg>`
const text = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const categories = {light:'Освещение', wifi:'Интернет', leak:'Сантехника', desk:'Мебель', clean:'Уборка', locker:'Другое'}
const roles = ['Ученик', 'Сотрудник', 'Администрация', 'Исполнитель']
const states = ['Новая','В работе','Решена','Отклонена']
const buildings = ['Интернат','Корпус А','Корпус Б','Территория']
let user=null, tickets=[], workers=[], updates=[], today=''
let activeRoom=0
const modal = $('dialog')
const content = $('#content')
const page = $('#page')
let role = -1, current = 'home', selectedBuilding = -1, floor = 0
let levelFilter = 0
let search = '', category = '', statusFilter = 'active'
let noticeTimer, exitTimer
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const find = id => tickets.find(t => t.id === Number(id))
const locationName = t => [buildings[t.building], t.floor && `${t.floor} этаж`, t.place].filter(Boolean).join(' · ')
const statusText = t => `<span class="state s${t.state}">${states[t.state]}</span>`
const photo = t => t.image
const mine = t => role>=2 || t.own || t.supported
const myList = () => tickets.filter(mine).sort((a,b) => role === 2 ?
  Number(Boolean(b.review?.problem))-Number(Boolean(a.review?.problem)) ||
  a.state-b.state || Number(!!a.worker)-Number(!!b.worker) || b.votes-a.votes : 0)
const sectionName = () => ['Мои обращения','Мои обращения','Очередь интерната','Мои работы'][role]
const listTitle = () => current==='mine' ? sectionName() : current==='search' ? 'Поиск по интернату' : role===3 ? 'Работы по лицею' : role===2 ? 'Заявки интерната' : 'Поломки в лицее'
const emptyList = () => role===3 ? 'Вам пока не назначены работы в лицее'
  : role===2 ? 'В очереди интерната пока нет открытых заявок'
  : 'Пока нет открытых поломок. Можно отметить место на карте.'
const option = (value, label, selected) => `<option value="${value}" ${String(value) === String(selected) ? 'selected' : ''}>${text(label)}</option>`
const options = (list, selected) => list.map((label,i) => option(i,label,selected)).join('')
const catOptions = selected => Object.entries(categories).map(([key,label]) => option(key,label,selected)).join('')
function toast(message) {
  clearTimeout(noticeTimer)
  $('#notice').textContent = message
  $('#notice').classList.add('show')
  noticeTimer = setTimeout(() => $('#notice').classList.remove('show'), 2600)
}

function primeIcons(root=document) {
  root.querySelectorAll('svg').forEach(svg => {
    svg.querySelectorAll('path,rect,circle,line,polyline').forEach(el => {
      if (!el.getAttribute('pathLength')) el.setAttribute('pathLength','1')
    })
  })
}
function ink(el) {
  if (!el || reducedMotion.matches) return
  primeIcons(el)
  if(el.classList.contains('ink')){
    for(const a of el.getAnimations({subtree:true}))if(a.animationName)a.currentTime=0
    return
  }
  clearTimeout(el.inkTimer)
  el.inkTimer=setTimeout(()=>el.classList.remove('ink'),720)
  el.classList.add('ink')
}
let glassFrame = 0
document.addEventListener('pointermove', event => {
  const glass = event.target.closest?.('.glass,dialog')
  if (!glass || glassFrame) return
  glassFrame = requestAnimationFrame(() => {
    glassFrame = 0
    const box = glass.getBoundingClientRect()
    glass.style.setProperty('--gx', `${((event.clientX - box.left) / box.width) * 100}%`)
    glass.style.setProperty('--gy', `${((event.clientY - box.top) / box.height) * 100}%`)
  })
}, {passive:true})
document.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (button && !button.closest('#top,#reset,#help') && !(button.closest('nav')&&button.dataset.page!==current)) ink(button)
}, true)

function renderChrome() {
  const tab = current === 'search' ? 'home' : current
  const unchanged=document.body.dataset.tab===tab && !$('#auth') && $('nav [aria-current=page]') && renderChrome.role===role
  renderChrome.role=role
  $('#bell').classList.toggle('unread', updates.some(u => !u.read))
  $('#add').dataset.new=category
  if(unchanged)return
  document.body.dataset.tab = tab
  $('main').inert = tab === 'model'
  if(!$('#search').firstElementChild)$('#search').innerHTML = icon('search',21)
  if(!$('#bell').firstElementChild)$('#bell').innerHTML = icon('bell',21)
  $('#add').hidden = role > 1
  if(!$('#add').firstElementChild)$('#add').innerHTML = icon('plus',27)+'<span>Сообщить о поломке</span>'
  window.liquid?.refresh()
  $('#mark').hidden = !user || role > 1
  if(!$('#mark').firstElementChild)$('#mark').innerHTML = icon('pin',20)
  $('nav [data-page=mine] span').textContent = ['Мои','Мои','Очередь','Работы'][role]
  document.querySelectorAll('nav button').forEach((el,i)=>{
    if(el.dataset.page === tab){
      const fresh = el.getAttribute('aria-current') !== 'page'
      el.classList.remove('unfill','fold')
      el.setAttribute('aria-current','page')
      $('nav').style.setProperty('--slot',i)
      window.liquid?.select(i)
      if (fresh) ink(el)
    } else {
      if (el.dataset.page === 'mine' && el.getAttribute('aria-current') === 'page' && !reducedMotion.matches) {
        el.classList.remove('ink')
        el.classList.add('unfill')
      }
      if (el.dataset.page === 'model' && el.getAttribute('aria-current') === 'page' && !reducedMotion.matches) {
        el.classList.remove('ink')
        el.classList.add('fold')
        clearTimeout(el.foldTimer)
        el.foldTimer = setTimeout(() => el.classList.remove('fold'), 520)
      }
      el.removeAttribute('aria-current')
    }
  })
  primeIcons($('footer'))
}

function thumbnail(t){
  const url=photo(t)
  return /^assets\/ticket-[\w-]+\.jpg$/.test(url)?url.replace('assets/','assets/thumbs/'):url
}
function row(t) {
  return `<button class="row" data-detail="${t.id}">
    <img loading="lazy" decoding="async" src="${thumbnail(t)}" alt=""><span><b>${text(t.title)}</b><small>${text(locationName(t))}</small>
    ${role===3&&t.deadline?`<small class="${t.state<2&&t.deadline<today?'late':''}">До ${humanDay(t.deadline)}</small>`:''}
    <span class="meta">${statusText(t)}${t.state===2&&t.own&&!t.review?'<small>Оценить</small>':t.review?.problem?'<small class="late">Проверить</small>':role===2&&!t.worker&&t.state===0?'<small>Назначить</small>':''}<span class="votes"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="9" cy="7" r="4"/><path d="M2 21c0-10 14-10 14 0M16 3q7 4 0 8M17 14q5 1 5 7"/></svg> ${t.votes}</span></span></span>${icon('right',17)}</button>`
}
function rows(list) {
  return list.length ? list.map(row).join('') : `<p class="empty">${emptyList()}</p>`
}

const filters = {active:'Активные',all:'Все',0:'Новые',1:'В работе',2:'Решены',3:'Отклонены'}
function results() {
  const query = search.trim().toLowerCase()
  const visible = (current === 'mine' ? myList() : tickets).filter(t =>
    (!category || category === t.cat) && (statusFilter === 'all' || (statusFilter === 'active' ? t.state < 2 : Number(statusFilter) === t.state))
    && (selectedBuilding === -1 || t.building === selectedBuilding) && (!levelFilter || levelFilter === t.floor)
    && (!query || `№${t.id} ${t.title} ${locationName(t)} ${categories[t.cat]}`.toLowerCase().includes(query)))
  const list=$('#results')
  if(visible.length)renderRows(list,visible)
  else if(!list.querySelector(".empty"))list.innerHTML=`<div class="empty">${icon('search',30)}<b>В лицее таких заявок нет</b>
    <button data-action="clear">Сбросить фильтры</button></div>`
  window.liquid?.refresh()
  $('#total').textContent = visible.length
}

function filterSheet(){
  sheet('Фильтры',`<form id="filters">
    <label>Статус<select name="status">${['active','all','0','1','2','3'].map(k=>option(k,filters[k],statusFilter)).join('')}</select></label>
    <label>Категория<select name="category"><option value="">Все категории</option>${catOptions(category)}</select></label>
    <div class="pair"><label>Корпус<select name="block"><option value="-1">Все</option>${options(buildings,selectedBuilding)}</select></label>
    <label>Этаж<select name="level">${options(['Все','1','2','3'],levelFilter)}</select></label></div>
    <button class="primary">Применить</button><button type="button" data-action="clear">Сбросить</button></form>`)
}

function render() {
  renderChrome()
  if(current==='model') return
  if(current==='profile') { profile(); return }
  const oldList=$('#results')

  const title = listTitle()
  const extra = [category,selectedBuilding!==-1,levelFilter].filter(Boolean).length
  const quick=['active','1','2','all']
  if(!quick.includes(statusFilter))quick.splice(1,0,statusFilter)
  const top = `<div class="panel-top">
    <div class="heading">
      <h1>${title} <span id="total"></span></h1>
      <button class="filter" data-action="filters">${icon('filter',18)} Фильтры${extra?' · '+extra:''}</button>
    </div>
    ${current === 'search' ? `<label class="search">${icon('search',20)}<input id="query" type="search" value="${text(search)}" placeholder="Холл, столовая, класс или номер" aria-label="Поиск по заявкам лицея"></label>` : ''}
    <div class="chips" role="group" aria-label="Статус заявки">${quick.map(key=>`<button data-status="${key}" aria-pressed="${statusFilter===key}">${filters[key]}</button>`).join('')}</div>
    </div>`
  const head=page.querySelector('.panel-top')
  const sameSearch=!!head&&(current==='search')===!!page.querySelector('#query')
  const sameChips=sameSearch&&[...head.querySelectorAll('[data-status]')].map(b=>b.dataset.status).join()===quick.join()
  if(oldList&&sameChips){
    const heading=head.querySelector('h1')
    heading.childNodes[0].textContent=title+' '
    const filter=head.querySelector('.filter')
    filter.innerHTML=icon('filter',18)+' Фильтры'+(extra?' · '+extra:'')
    head.querySelectorAll('[data-status]').forEach(button=>button.setAttribute('aria-pressed',statusFilter===button.dataset.status))
    const query=page.querySelector('#query')
    if(query&&query.value!==search)query.value=search
  }else if(oldList)page.querySelector('.panel-top').outerHTML=top
  else page.innerHTML=top+'<section id="results" aria-label="Список заявок"></section>'
  results()
  alignStatus(false)
}

function alignStatus(animate){
  const button=page.querySelector('.chips [aria-pressed=true]')
  if(!button)return
  const bar=button.parentNode
  let lens=bar.querySelector('i')
  if(!lens){
    lens=document.createElement('i')
    lens.setAttribute('aria-hidden','true')
    bar.prepend(lens)
  }
  const x=button.offsetLeft,w=button.offsetWidth,left=bar.scrollLeft,width=bar.clientWidth
  const prevX=animate&&!reducedMotion.matches?lens.offsetLeft:0
  const prevW=animate&&!reducedMotion.matches?lens.offsetWidth:0
  lens.effect?.cancel()
  lens.style.width=w+'px'
  lens.style.transform='translate3d('+x+'px,0,0)'
  if(prevW&&w){
    lens.effect=lens.animate([
      {transform:'translate3d('+prevX+'px,0,0) scaleX('+prevW/w+')'},
      {transform:lens.style.transform}
    ],{duration:365,easing:'cubic-bezier(.22,.91,.26,1.05)'})
  }
  if(x<left+8||x+w>left+width-8)
    bar.scrollTo({left:x-(width-w)/2,behavior:animate&&!reducedMotion.matches?'smooth':'instant'})
}
window.addEventListener('resize',()=>alignStatus(false))
document.fonts.ready.then(()=>alignStatus(false))
// The same ticket keeps its node and decoded thumbnail across filters and tabs.
const rowPool=new Map()
function renderRows(list,visible){
  const wanted=new Set(visible.map(t=>String(t.id)))
  const next=visible.map(t=>{
    const key=String(t.id),markup=row(t)
    let node=rowPool.get(key)
    if(node?.source!==markup){
      const tpl=document.createElement('template')
      tpl.innerHTML=markup
      node=tpl.content.firstElementChild
      node.source=markup
      rowPool.set(key,node)
    }
    return node
  })
  for(const node of Array.from(list.children)){
    const id=node.dataset.detail
    if(!wanted.has(id)||rowPool.get(id)!==node)node.remove()
  }
  let cursor=list.firstElementChild
  for(const node of next){
    if(cursor===node)cursor=cursor.nextElementSibling
    else list.insertBefore(node,cursor)
  }
  if(rowPool.size>Math.max(90,visible.length)){
    for(const [key] of rowPool){
      if(!wanted.has(key))rowPool.delete(key)
      if(rowPool.size<=90)break
    }
  }
}

const listMotion=(()=>{
  let layer
  const playing=new Map()
  function clear(){
    layer?.remove()
    layer=null
    for(const anim of playing.values())anim.cancel()
    playing.clear()
  }
  function rowBox(list,node,box){
    if(playing.has(node)||node.getAnimations().length)return node.getBoundingClientRect()
    const top=box.top+node.offsetTop-list.offsetTop-list.scrollTop
    const left=box.left+node.offsetLeft-list.offsetLeft
    return {top,left,width:node.offsetWidth,height:node.offsetHeight,bottom:top+node.offsetHeight}
  }
  function visibleRows(){
    const list=page.querySelector('#results,.profiles')
    if(!list)return []
    const box=list.getBoundingClientRect()
    const rows=[]
    const children=list.children
    let start=0,end=children.length
    if(list.scrollTop>0)while(start<end){
      const mid=(start+end)>>1
      if(rowBox(list,children[mid],box).bottom<=box.top)start=mid+1
      else end=mid
    }
    for(let i=start;i<children.length;i++){
      const node=children[i]
      const r=rowBox(list,node,box)
      if(r.top>=box.bottom)break
      if(r.bottom<=box.top||!r.height)continue
      rows.push({node,r})
    }
    return rows
  }
  function before(){
    if(reducedMotion.matches||current==='model'||!user||page.querySelector('#auth')){
      clear()
      return null
    }
    const box=page.getBoundingClientRect()
    const items=visibleRows().map(({node,r})=>({
      node,r,alpha:playing.has(node)?Number(getComputedStyle(node).opacity):1
    }))
    const list=page.querySelector('#results,.profiles')
    const top=list?.getBoundingClientRect().top??box.top
    const profile=list?.classList.contains('profiles')
    clear()
    return {box,top,items,profile}
  }
  function run(node,frames,options){
    playing.get(node)?.cancel()
    node.style.willChange='transform,opacity'
    const anim=node.animate(frames,{...options,fill:'backwards'})
    playing.set(node,anim)
    anim.onfinish=()=>{
      if(playing.get(node)===anim){
        playing.delete(node)
        node.style.willChange=''
      }
    }
  }
  function after(old,dir=1,tab=false){
    if(reducedMotion.matches||current==='model')return
    const sign=dir||1
    const rows=visibleRows()
    const live=new Set(rows.map(({node})=>node))
    const previous=new Map(old?.items.map(it=>[it.node,it]))
    const leaving=old?.items.filter(it=>!live.has(it.node))||[]
    const ease='cubic-bezier(.2,.8,.2,1)'
    if(leaving.length){
      const group=document.createElement('div')
      layer=group
      group.className='departures '+(old.profile?'profile-exit':'row-exit')
      group.inert=true
      group.setAttribute('aria-hidden','true')
      group.style.top=(old.top-old.box.top)+'px'
      let exit
      for(const [i,{node,r,alpha}] of leaving.entries()){
        const copy=node.cloneNode(true)
        copy.removeAttribute('id')
        copy.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'))
        copy.removeAttribute('data-detail')
        Object.assign(copy.style,{position:'absolute',margin:'0',left:r.left-old.box.left+'px',
          top:r.top-old.top+'px',width:r.width+'px',height:r.height+'px'})
        group.append(copy)
        exit=copy.animate([{opacity:alpha,transform:'none'},
          {opacity:0,transform:'translate3d('+(-sign*(tab?34:24))+'px,0,0) scale(.976)'}],
          {duration:142,delay:Math.min(i,5)*8,fill:'both',easing:'cubic-bezier(.36,0,.65,.78)'})
      }
      page.append(group)
      exit.onfinish=()=>{group.remove();if(layer===group)layer=null}
    }
    for(const [i,{node,r}] of rows.entries()){
      const prior=previous.get(node)
      const dy=prior?prior.r.top-r.top:0
      const keep=prior&&Math.abs(dy)<Math.max(220,3*r.height)
      if(keep&&Math.abs(dy)<.5&&prior.alpha>=.99)continue
      const delay=keep?0:(leaving.length?78:0)+Math.min(i,6)*13
      const from=keep?'translate3d(0,'+dy+'px,0)':
        'translate3d('+sign*(tab?36:24)+'px,5px,0) scale(.985)'
      run(node,[{transform:from,opacity:keep?prior.alpha:0},{transform:'none',opacity:1}],
          {duration:keep?350:315,delay,easing:ease})
    }
    if(tab){
      const heading=page.querySelector('.panel-top')
      if(heading)run(heading,[{opacity:.3,transform:'translateX('+sign*16+'px)'},{opacity:1,transform:'none'}],{duration:270,easing:ease})
    }
  }
  reducedMotion.addEventListener('change',clear)
  return {before,after,clear}
})()

function go(key) {
  if (!user) return
  if (modal.open) closeSheet()
  const order=['model','home','mine','profile']
  const direction=Math.sign(order.indexOf(key)-order.indexOf(current))
  const previous=key==='model'?(listMotion.clear(),null):listMotion.before()
  if(current!==key)window.dispatchEvent(new Event("route-change"))
  current = key
  search = category = ''
  statusFilter = key==='home' ? 'active' : 'all'
  selectedBuilding = -1
  levelFilter = 0
  render()
  if ($('#results')) $('#results').scrollTop = 0
  if (key === 'search') $('#query').focus()
  if(key!=='model')listMotion.after(previous,direction,true)
  if (key==='model') window.dispatchEvent(new Event('model-open'))
}

// Keep the original form controls for FormData and validation, but use one
// shared dialog so the menu can sit above both the map and a scrolled sheet.
const choices=$('#choices')
const optionList=$('#choices .options')
let choiceSource=null
$('#choices button').innerHTML=icon('close',18)
let choiceExit
function closeChoices(){
  if(!choices.open||choices.classList.contains('leaving'))return
  if(reducedMotion.matches)return choices.close()
  choices.classList.add('leaving')
  clearTimeout(choiceExit)
  choiceExit=setTimeout(()=>{
    choices.close()
    choices.classList.remove('leaving')
  },360)
}
$('#choices button').onclick=()=>closeChoices()
choices.addEventListener('close',()=>{
  clearTimeout(choiceExit)
  choices.classList.remove('leaving')
  choiceSource?.trigger.setAttribute('aria-expanded','false')
  choiceSource=null
})
choices.onclick=event=>{
  if(event.target!==choices)return
  const rect=choices.getBoundingClientRect()
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeChoices()
}
function optionIcon(select,value){
  return ['category','cat'].includes(select.name)&&Object.hasOwn(categories,value)?
    `<i class="category-mark ${value}">${icon(value,20)}</i>`:''
}
function updateChoices(root){
  for(const select of root.querySelectorAll('select')){
    if(!select.trigger){
      const trigger=document.createElement('button')
      trigger.type='button'
      trigger.className='choice-trigger'
      trigger.setAttribute('aria-haspopup','dialog')
      trigger.setAttribute('aria-controls','choices')
      trigger.setAttribute('aria-expanded','false')
      select.caption=select.getAttribute('aria-label')||select.closest('label')?.firstChild.textContent.trim()||'Выберите значение'
      select.trigger=trigger
      select.hidden=true
      select.before(trigger)
      trigger.onclick=()=>openChoices(select)
      select.oninvalid=e=>{
        e.preventDefault()
        if(!choices.open&&select.form?.querySelector('input:invalid,select:invalid,textarea:invalid')===select)openChoices(select)
      }
    }
    const label=select.selectedOptions[0]?.textContent||select.caption
    const trigger=select.trigger
    trigger.disabled=select.disabled
    trigger.setAttribute('aria-label',`${select.caption}: ${label}`)
    trigger.innerHTML=`${optionIcon(select,select.value)}<span>${text(label)}</span>${icon('down',17)}`
  }
}
function openChoices(select){
  if(select.disabled||choices.open)return
  choiceSource=select
  select.trigger.setAttribute('aria-expanded','true')
  $('#choices-title').textContent=select.caption
  optionList.replaceChildren()
  for(const item of select.options){
    if(item.disabled)continue
    const button=document.createElement('button')
    button.type='button'
    button.setAttribute('aria-pressed',item.selected)
    button.innerHTML=`${optionIcon(select,item.value)}<span>${text(item.textContent)}</span>${icon('check',18)}`
    button.onclick=()=>{
      closeChoices()
      select.value=item.value
      select.dispatchEvent(new Event('input',{bubbles:true}))
      select.dispatchEvent(new Event('change',{bubbles:true}))
      updateChoices(select.form||select.parentElement)
    }
    optionList.append(button)
  }
  choices.showModal()
  const active=optionList.querySelector('[aria-pressed=true]')||optionList.firstElementChild
  active?.focus({preventScroll:true})
  if(active)optionList.scrollTop=active.offsetTop-(optionList.clientHeight-active.offsetHeight)/2
}
choices.onkeydown=e=>{
  const items=[...optionList.children]
  const index=items.indexOf(e.target)
  const next={ArrowDown:index+1,ArrowUp:index-1,Home:0,End:items.length-1}[e.key]
  if(next===undefined)return
  e.preventDefault()
  items[(next+items.length)%items.length]?.focus()
}

function fly(from,to,reverse=false){
 if(reducedMotion.matches||!from.animate)return
 const a=from.getBoundingClientRect()
 const host=to.closest('dialog')
 if(host?.getAnimations)host.getAnimations().filter(x=>x.animationName==='open').forEach(x=>x.finish())
 const b=to.getBoundingClientRect()
 if(!a.width||!b.width)return
 if(!HTMLElement.prototype.showPopover){to.animate([{opacity:.4},{opacity:1}],220);return}
 // Place a temporary copy above both the scrolling list and the modal top layer.
 const ghost=from.cloneNode()
 ghost.removeAttribute("loading");ghost.removeAttribute('class')
 ghost.setAttribute('popover','manual')
 ghost.setAttribute('aria-hidden','true')
 const box=(r,radius)=>({left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',borderRadius:radius+'px'})
 Object.assign(ghost.style,{position:'fixed',margin:'0',inset:'auto',border:'none',padding:0,pointerEvents:'none',objectFit:'cover',...box(a,12)})
 const full=host?.id==='viewer'
 if(full){
   const ratio=Math.min(b.width/from.naturalWidth,b.height/from.naturalHeight)
   const w=from.naturalWidth*ratio,h=from.naturalHeight*ratio
   b.x+=(b.width-w)/2;b.y+=(b.height-h)/2;b.width=w;b.height=h
 }
 document.body.append(ghost);ghost.showPopover();ghost.style.maxHeight="none";ghost.style.maxWidth="none"
 const start=box(a,12),end=box(b,full?0:12)
 if(reverse)from.style.visibility='hidden'
 to.style.opacity='0'
 const run=ghost.animate([start,end],{duration:reverse?270:340,easing:'cubic-bezier(.22,.74,.18,1)',fill:'forwards'})
 run.finished.finally(()=>{ghost.remove();to.style.opacity='';from.style.visibility=''})

}

let sourceId=null,sheetOrigin=null,entry=null
document.addEventListener('click',event=>{
  const button=event.target.closest('button')
  if(!button||modal.open)return
  sheetOrigin=button.getBoundingClientRect()
  sourceId=button.dataset.detail||null
},true)
function transitionPhoto(reverse){
  if(!sourceId||reducedMotion.matches)return
  const thumb=page.querySelector('[data-detail="'+CSS.escape(sourceId)+'"] img')
  const large=content.querySelector('.large,.compare img')
  if(!thumb||!large||!thumb.naturalWidth)return
  const bounds=thumb.getBoundingClientRect()
  if(bounds.bottom<0||bounds.top>innerHeight)return
  if(reverse)fly(large,thumb,true)
  else fly(thumb,large)
}
function sheet(title, html) {
  const opening=!modal.open||modal.classList.contains('leaving')
  entry?.stop?.()

  clearTimeout(exitTimer)
  $('#form-error').textContent=''
  modal.classList.remove('wide')
  modal.classList.remove('leaving')
  modal.style.removeProperty('transform')
  content.innerHTML = `<h2 id="sheet-title">${text(title)}</h2>${html}`
  updateChoices(content)
  bindFolds(content)
  if (!modal.open) modal.showModal()
  content.scrollTop = 0
  if(opening&&!reducedMotion.matches&&sheetOrigin?.width){
    modal.getAnimations().filter(a=>a.animationName==='enter').forEach(a=>a.finish())
    const b=modal.getBoundingClientRect(),a=sheetOrigin
    if(sourceId&&content.querySelector('.large,.compare')){
      transitionPhoto(false)
      entry=window.glide(modal,{transform:['translateY(25px) scale(.96)','none']},.4,.02)
    }else{
      const dx=a.left+a.width/2-b.left-b.width/2,dy=a.top+a.height/2-b.top-b.height/2
      entry=window.glide(modal,{transform:[`translate(${dx}px,${dy}px) scale(${Math.max(.16,a.width/b.width)},${Math.max(.1,a.height/b.height)})`,'translate(0px,0px) scale(1,1)'],borderRadius:['78px','28px']},.4,.02)
    }
  }
}
function bindFolds(root=document){
  for(const details of root.querySelectorAll('details.fold')){
    if(details.dataset.fold)continue
    details.dataset.fold='1'
    const body=details.querySelector('.fold-body')
    const summary=details.querySelector('summary')
    if(!body||!summary)continue
    summary.addEventListener('click',event=>{
      if(reducedMotion.matches)return
      event.preventDefault()
      const opening=!details.open
      const seq=String((Number(body.dataset.seq)||0)+1)
      body.dataset.seq=seq
      body.dataset.moving='1'
      if(opening){
        details.open=true
        body.style.gridTemplateRows='0fr'
        requestAnimationFrame(()=>{
          if(body.dataset.seq===seq)body.style.gridTemplateRows='1fr'
        })
      }else{
        body.style.gridTemplateRows='1fr'
        requestAnimationFrame(()=>{
          if(body.dataset.seq===seq)body.style.gridTemplateRows='0fr'
        })
      }
      const finish=()=>{
        if(body.dataset.seq!==seq)return
        body.dataset.moving=''
        body.style.gridTemplateRows=''
        if(!opening)details.open=false
      }
      body.addEventListener('transitionend',event=>{
        if(event.target===body)finish()
      },{once:true})
      setTimeout(finish,480)
    })
  }
}
function closeSheet() {
  if(!modal.open||modal.classList.contains('leaving'))return
  transitionPhoto(true)
  sourceId=null;origin=null
  modal.classList.add('leaving')
  modal.style.removeProperty('transform')
  exitTimer = setTimeout(() => {
    modal.close()
    content.replaceChildren()
    modal.classList.remove('leaving')
    window.dispatchEvent(new Event('tickets-changed'))
  }, reducedMotion.matches ? 0 : 360)
}

function detail(t) {
  const description=t.description||(t.history[0]?.note!==t.title?t.history[0]?.note:'')
  const step = t.state === 2 ? 3 : t.state === 1 ? 2 : t.worker != null ? 1 : 0
  const tracker = t.state === 3 ? '' : `<ol class="tracker">${['Создана','Назначена','В работе','Решена'].map((s,i) =>
    `<li class="${step>=i ? 'passed' : ''}" ${step===i ? 'aria-current="step"' : ''}>${s}</li>`).join('')}</ol>`
  const comparison = t.after ? `<div class="compare"><img src="${t.after}" alt="После ремонта"><img class="before" src="${photo(t)}" alt="До ремонта"><input type="range" aria-label="Сравнить фото до и после" value="50"></div>
  <div class="pair captions"><span>До</span><span>После</span></div>` : `<img class="large" src="${photo(t)}" alt="${text(t.title)}">`
  sheet(`Заявка №${t.id}`, `${comparison}
    <div class="ticket-heading">${statusText(t)} · ${categories[t.cat]} · Поддержали: ${t.votes}</div>
    <h2>${text(t.title)}</h2><button class="place" data-locate="${t.id}">${icon('pin',17)} ${text(locationName(t))}</button>
    ${tracker}
    ${description ? `<p>${text(description)}</p>` : ''}
    ${t.worker != null ? `<p>${text(t.workerName)} · ${text(t.workerJob)}${t.deadline ? ' · до ' + t.deadline.split('-').reverse().join('.') : ''}${t.priority != null ? ' · ' + ['Обычный','Высокий','Срочный'][t.priority] + ' приоритет' : ''}</p>` : ''}
    <details class="timeline fold"><summary>История заявки · ${t.history.length}</summary>
      <div class="fold-body"><div class="fold-inner">${t.history.map(e=>`<div><b>${text(e.action)}</b><small>${humanTime(e.at)}</small><p>${text(e.note)}</p></div>`).join('')}</div></div>
    </details>
    ${t.review?`<blockquote><b>${t.review.score} / 5 · ${t.review.problem?'Проблема осталась':'Ремонт подтвержден'}</b><p>${text(t.review.comment)}</p></blockquote>`:''}
    <div id="actions">${actions(t)}</div>`)
}

function fileInput(label) {
  return `<fieldset class="upload"><legend>${label}</legend>
    <div class="photo-actions">
      <label>${icon('album',22)}Галерея<input type="file" accept="image/*" name="photo" required aria-label="Выбрать из галереи"></label>
      <label>${icon('camera',22)}Камера<input type="file" accept="image/*" capture="environment" aria-label="Снять на камеру"></label>
    </div>
    <div class="attachment" hidden><img alt="Выбранное фото"><span></span><button type="button" aria-label="Удалить фото">${icon('close',17)}</button></div>
    <small>До 15 МБ. Снимайте только поломку в лицее, без лиц и личных данных.</small></fieldset>`
}

function create(cat,room=0,mark=null) {
  const building = mark ? 0 : Math.max(0,selectedBuilding)
  const level = room ? roomFloor(room) : mark ? (mark.y>=3.14?2:1) : levelFilter || floor || 2
  sheet('Сообщить о поломке', `<form id="create">
    ${mark?`<p class="marked">${icon('pin',16)} Отмечено на карте интерната: ${text(rooms[room-1][0])}</p>
    <input type="hidden" name="mx" value="${mark.x}"><input type="hidden" name="my" value="${mark.y}"><input type="hidden" name="mz" value="${mark.z}">`:''}
    ${mark?'':scanRoomButton()}
    ${fileInput('Сфотографируйте поломку')}
    <label>Категория<select name="cat"><option value="" disabled ${cat ? '' : 'selected'}>Выберите категорию</option>${catOptions(cat)}</select></label>
    <div class="pair"><label>Корпус<select name="building">${options(buildings,building)}</select></label>
    <label>Этаж<select name="floor" ${building === 3 ? 'disabled' : ''}><option value="0" disabled ${building === 3 ? 'selected' : ''}>На улице</option>${[1,2,3].map(f => option(f,f,building===3 ? 0 : level)).join('')}</select></label></div>
    <label>Точка на 3D-карте<select name="room"><option value="0">Без привязки</option>${rooms.map(([name],i)=>option(i+1,`${roomFloor(i+1)} этаж · ${name}`,room)).join('')}</select></label>
    <label>Место<input name="place" value="${room?text(rooms[room-1][0]):''}" required maxlength="55" placeholder="Холл 2-го этажа, столовая или шкафчики"></label>
    <label>Что случилось?<textarea name="title" required maxlength="120" placeholder="Например, не горит свет у шкафчиков"></textarea></label>
    <div class="suggest" aria-live="polite"></div><button class="primary">Отправить в лицей ${icon('arrow',20)}</button>
    <small>При опасности сразу сообщите взрослому в лицее. Не указывайте личные данные.</small></form>`)
  $('#create [name=cat]').required = true
  assist($('#create'))
  $('#create [name=room]').disabled = building===3
  updateChoices(content)
}

document.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (!button) return
  const d = button.dataset
  if (d.action==='close') return closeSheet()
  if (!user) return
  if(d.status && d.status!==statusFilter){
    const direction=Math.sign(button.offsetLeft-$('.chips [aria-pressed=true]').offsetLeft)
    const previous=listMotion.before()
    statusFilter=d.status
    for(const tab of page.querySelectorAll('[data-status]'))tab.setAttribute('aria-pressed',tab===button)
    results()
    alignStatus(true)
    $('#results').scrollTop=0
    listMotion.after(previous,direction)
  }
  if (d.action) ({filters:filterSheet, notifications, clear:()=>go(current)})[d.action]?.()
  if (d.page && d.page!==current) go(d.page)
  if ('new' in d) create(d.new,current==='model'||(wide.matches&&selectedBuilding===-1&&!levelFilter)?activeRoom:0)
  if (d.detail && find(d.detail)) detail(find(d.detail))
  if (d.locate) {
    const t = find(d.locate)
    go('model')
    const where = t.room
    window.dispatchEvent(new CustomEvent('locate',{detail:{level:t.floor<=2?t.floor:0,room:where}}))
    toast(where ? `Показано помещение: ${rooms[where-1][0]}` : t.floor && t.floor<=2 ? 'Показан этаж, точка на карте не отмечена' : 'Этого места нет в модели интерната')
  }
})
document.addEventListener('change',({target})=>{
  if(target.type!=='file'||!target.closest('.upload')||!target.files.length)return
  const field=target.closest('.upload')
  const inputs=[...field.querySelectorAll('input')]
  const attachment=field.querySelector('.attachment')
  const image=attachment.querySelector('img')
  const file=target.files[0]
  function reset(selected){
    for(const input of inputs){
      if(input!==selected)input.value=''
      input.removeAttribute('name')
      input.required=false
      input.setCustomValidity('')
    }
    const active=selected||inputs[0]
    active.name='photo'
    active.required=true
    attachment.hidden=!selected
    image.removeAttribute('src')
    image.hidden=true
  }
  reset(target)
  attachment.querySelector('button').onclick=()=>reset(null)
  const caption=attachment.querySelector('span')
  if(file.size>15*1024*1024){
    caption.textContent='Фото больше 15 МБ. Выберите другое.'
    target.setCustomValidity(caption.textContent)
    return
  }
  caption.textContent=file.name
  const url=URL.createObjectURL(file)
  const preview=new Image()
  preview.onload=preview.onerror=()=>{
    if(target.files[0]===file&&preview.naturalWidth){
      preview.alt=image.alt
      image.replaceWith(preview)
    }
    URL.revokeObjectURL(url)
  }
  preview.src=url
})
document.addEventListener('input', ({target}) => {
  if (target.setCustomValidity) target.setCustomValidity('')
  if (target.id === 'query') { search = target.value; results() }
  if (target.type === 'range') target.parentNode.style.setProperty('--split',`${target.value}%`)
  if (target.name === 'building') {
    const level = target.form.elements.floor
    level.disabled = target.value === '3'
    level.value = level.disabled ? 0 : 1
    target.form.elements.room.value='0'
    target.form.elements.room.disabled=level.disabled
  }
  if(target.name==='floor') target.form.elements.room.value='0'
  if(target.name==='room' && Number(target.value)){
    const id=+target.value
    target.form.elements.floor.value=roomFloor(id)
    target.form.elements.place.value=rooms[id-1][0]
  }
  if(target.tagName==='SELECT'&&target.form)updateChoices(target.form)
})

// Only the handle captures swipes so the form and photo comparison can scroll normally.
const grip = $('.grip')
let drag
grip.onpointerdown = event => {
  grip.setPointerCapture(event.pointerId)
  drag = {y:event.clientY, start:performance.now()}
  modal.classList.add('dragging')
}
grip.onpointermove = event => {
  if (drag) modal.style.transform = `translateY(${Math.max(0,event.clientY-drag.y)}px)`
}
grip.onpointerup = event => {
  if (!drag) return
  const dy = event.clientY - drag.y
  if (dy > 105 || (dy > 35 && dy / (performance.now()-drag.start) > .55)) closeSheet()
}
grip.onlostpointercapture = () => {
  drag = null
  modal.classList.remove('dragging')
  modal.style.removeProperty('transform')
}
modal.oncancel = event => { event.preventDefault(); closeSheet() }
modal.onclick = event => {
  if (event.target !== modal) return
  const r = modal.getBoundingClientRect()
  if (event.clientY < r.top || event.clientX < r.left || event.clientX > r.right) closeSheet()
}
$('.close').innerHTML = icon('close',19)
for(const bar of document.querySelectorAll('.switch')){
  if(bar.matches('nav')&&window.liquid)continue
  const lens=bar.querySelector('i')
  const buttons=[...bar.querySelectorAll('button')]
  let gesture=null,blockClick=false
  function track(x){
    const {start,width}=gesture
    const slot=Math.max(0,Math.min(buttons.length-1,(x-start)/width-.5))
    const nearest=Math.round(slot)
    bar.style.setProperty('--drag-slot',slot)
    lens.style.setProperty('--shine',`${Math.max(8,Math.min(92,100*((x-start)/width-slot)))}%`)
    if(gesture.index!==nearest){
      buttons.forEach((button,i)=>button.classList.toggle('preview',i===nearest))
      gesture.index=nearest
    }
  }
  function finish(event,commit){
    if(!gesture||gesture.id!==event.pointerId)return
    const {index,moved}=gesture
    gesture=null
    if(moved&&commit)bar.style.setProperty('--slot',index)
    bar.classList.remove('tracking')
    requestAnimationFrame(()=>bar.style.removeProperty('--drag-slot'))
    lens.style.removeProperty('--shine')
    buttons.forEach(button=>button.classList.remove('preview'))
    if(moved&&commit){
      blockClick=true
      const target=buttons[index]
      if(!target.matches('[aria-current=page],[aria-pressed=true]'))target.click()
    }
  }
  bar.addEventListener('pointerdown',event=>{
    if(bar.matches('nav.live'))return
    if(!event.isPrimary||event.button!==0||gesture)return
    blockClick=false
    const rect=buttons[0].getBoundingClientRect()
    gesture={id:event.pointerId,x:event.clientX,start:rect.left,width:rect.width,moved:false}
    const source=event.target.closest('button')||bar
    source.setPointerCapture(event.pointerId)
  })
  bar.addEventListener('pointermove',event=>{
    if(!gesture||gesture.id!==event.pointerId)return
    if(!gesture.moved&&Math.abs(event.clientX-gesture.x)<4)return
    gesture.moved=true
    bar.classList.add('tracking')
    track(event.clientX)
  })
  bar.addEventListener('pointerup',event=>finish(event,true))
  bar.addEventListener('pointercancel',event=>finish(event,false))
  bar.addEventListener('lostpointercapture',event=>finish(event,false))
  bar.addEventListener('click',event=>{
    // A touch release can dispatch an extra click on the original captured tab.
    if(blockClick&&event.isTrusted&&event.detail!==0){
      blockClick=false
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  },true)
  bar.addEventListener('contextmenu',event=>event.preventDefault())
}
