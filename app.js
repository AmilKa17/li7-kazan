const $ = selector => document.querySelector(selector)
const icons = {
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
const icon = (name, size = 24) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`
const text = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const categories = {light:'Освещение', wifi:'Интернет', leak:'Сантехника', desk:'Мебель', clean:'Уборка', locker:'Другое'}
const roles = ['Ученик', 'Сотрудник', 'Администрация', 'Исполнитель']
const names = ['Амиль','Мария','Анна','Ильдар']
const states = ['Новая','В работе','Решена','Отклонена']
const buildings = ['Интернат','Корпус А','Корпус Б','Территория']
const workers = ['Ильдар · электрик','Азат · мастер','Роман · сеть','Дина · уборка']
const picture = key => `assets/ticket-${key}.jpg`
const tickets = [
  {id:47, cat:'light', title:'Не горит светильник', building:0, floor:2, place:'У кабинета 24', state:0, votes:7, description:'Лампа мигает и гаснет. Вечером в коридоре темно.'},
  {id:46, cat:'desk', title:'Сломана парта', building:1, floor:3, place:'Кабинет 312', state:1, votes:3, owner:0, worker:0, note:'Крепление привезут сегодня после занятий.', deadline:'2026-12-21', description:'Парта у окна шатается.'},
  {id:45, cat:'wifi', title:'Пропадает Wi-Fi', building:2, floor:1, place:'Холл', state:0, votes:11, description:'На переменах часто теряется связь.'},
  {id:44, cat:'leak', title:'Протечка на потолке', building:0, floor:2, place:'Общая комната', state:0, votes:2, owner:1, description:'В углу у окна появилось мокрое пятно.'},
  {id:43, cat:'locker', title:'Дверца шкафчика', building:1, floor:1, place:'Раздевалка', state:3, votes:1, note:'Мастер уже получил такую заявку.'},
  {id:42, cat:'clean', title:'Разлита вода', building:2, floor:1, place:'Столовая', state:1, votes:4, worker:3, note:'Сотрудник уже идет.'},
  {id:41, cat:'light', title:'Свет в коридоре', building:1, floor:2, place:'Коридор', state:2, votes:9, owner:0, worker:0, note:'Заменили лампы и проверили свет.', after:picture('after')},
  {id:40, cat:'locker', image:picture('window'), title:'Треснуло стекло', building:1, floor:3, place:'Кабинет 305', state:0, votes:5},
]
const updates = [{id:46, role:0, message:'Мастер принял заявку в работу.'}]
const supports = new Set()
const modal = $('dialog')
const content = $('#content')
const page = $('#page')
let role = 0, worker = 0, current = 'home', selectedBuilding = -1, floor = 0
let levelFilter = 0
let search = '', category = '', statusFilter = 'active'
let noticeTimer, exitTimer
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const find = id => tickets.find(t => t.id === Number(id))
const locationName = t => [buildings[t.building], t.floor && `${t.floor} этаж`, t.place].filter(Boolean).join(' · ')
const statusText = t => `<span class="state s${t.state}">${states[t.state]}</span>`
const photo = t => t.image || picture(t.cat)
const mine = t => role === 2 || (role === 3 ? t.worker === worker : t.owner === role || supports.has(`${role}/${t.id}`))
const forMe = u => u.role === role && (role !== 3 || u.worker === worker)
const myList = () => tickets.filter(mine).sort((a,b) => role === 2 ? a.state - b.state || b.votes - a.votes : 0)
const sectionName = () => ['Мои заявки','Мои заявки','Очередь','Мои работы'][role]
const option = (value, label, selected) => `<option value="${value}" ${String(value) === String(selected) ? 'selected' : ''}>${label}</option>`
const options = (list, selected) => list.map((label,i) => option(i,label,selected)).join('')
const catOptions = selected => Object.entries(categories).map(([key,label]) => option(key,label,selected)).join('')
function toast(message) {
  clearTimeout(noticeTimer)
  $('#notice').textContent = message
  $('#notice').classList.add('show')
  noticeTimer = setTimeout(() => $('#notice').classList.remove('show'), 2600)
}

function renderChrome() {
  const tab = current === 'search' ? 'home' : current
  document.body.dataset.tab = tab
  $('main').inert = tab === 'model'
  $('#search').innerHTML = icon('search',21)
  $('#bell').innerHTML = icon('bell',21)
  $('#bell').classList.toggle('unread', updates.some(u => forMe(u) && !u.read))
  $('#add').hidden = role > 1
  $('#add').innerHTML = icon('plus',30)
  $('#add').dataset.new = category
  $('nav span').textContent = ['Мои','Мои','Очередь','Работы'][role]
  document.querySelectorAll('nav button').forEach((el,i)=>{
    if(el.dataset.page === tab){
      el.setAttribute('aria-current','page')
      $('nav').style.setProperty('--slot',i)
    } else el.removeAttribute('aria-current')
  })
}

function row(t) {
  return `<button class="row" data-detail="${t.id}">
    <img src="${photo(t)}" alt=""><span><b>${text(t.title)}</b><small>${text(locationName(t))}</small>
    <span class="meta">${statusText(t)}<span class="votes"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="9" cy="7" r="4"/><path d="M2 21c0-10 14-10 14 0M16 3q7 4 0 8M17 14q5 1 5 7"/></svg> ${t.votes}</span></span></span>${icon('right',17)}</button>`
}
function rows(list) {
  return list.length ? list.map(row).join('') : '<p class="empty">Здесь пока нет заявок</p>'
}

const filters = {active:'Активные',all:'Все',0:'Новые',1:'В работе',2:'Решены',3:'Отклонены'}
function results() {
  const query = search.trim().toLowerCase()
  const visible = (current === 'mine' ? myList() : tickets).filter(t =>
    (!category || category === t.cat) && (statusFilter === 'all' || (statusFilter === 'active' ? t.state < 2 : Number(statusFilter) === t.state))
    && (selectedBuilding === -1 || t.building === selectedBuilding) && (!levelFilter || levelFilter === t.floor)
    && `№${t.id} ${t.title} ${locationName(t)} ${categories[t.cat]}`.toLowerCase().includes(query))
  $('#results').innerHTML = rows(visible)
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
  const scroll = $('#results')?.scrollTop || 0
  const title = current==='mine' ? sectionName() : current==='search' ? 'Поиск' : 'Заявки'
  const extra = [category,selectedBuilding!==-1,levelFilter].filter(Boolean).length
  page.innerHTML = `<div class="panel-top">
    <div class="heading">
      <h1>${title} <span id="total"></span></h1>
      <button class="filter" data-action="filters">${filters[statusFilter]}${extra?' +'+extra:''} ${icon('filter',17)}</button>
    </div>
    ${current === 'search' ? `<label class="search">${icon('search',20)}<input id="query" type="search" value="${text(search)}" placeholder="Кабинет, проблема или номер" aria-label="Поиск заявок"></label>` : ''}
    ${current==='mine' && role===2 ? '<p>Новые заявки по числу голосов</p>' : ''}
    </div><section id="results" aria-label="Список заявок"></section>`
  results()
  $('#results').scrollTop = scroll
}

function go(key) {
  if (modal.open) closeSheet()
  current = key
  search = category = ''
  statusFilter = key==='home' ? 'active' : 'all'
  selectedBuilding = -1
  levelFilter = 0
  render()
  if ($('#results')) $('#results').scrollTop = 0
  if (key === 'search') $('#query').focus()
  if (!reducedMotion.matches && key !== 'model') page.animate([
    {opacity:.35,transform:'translateY(14px) scale(.98)'},{opacity:1,transform:'none'}
  ],{duration:330,easing:'cubic-bezier(.16,.84,.22,1)'})
  if (key==='model') window.dispatchEvent(new Event('model-open'))
}

function sheet(title, html) {
  clearTimeout(exitTimer)
  modal.classList.remove('leaving')
  modal.style.removeProperty('transform')
  content.innerHTML = `<h2 id="sheet-title">${text(title)}</h2>${html}`
  if (!modal.open) modal.showModal()
  content.scrollTop = 0
}
function closeSheet() {
  modal.classList.add('leaving')
  modal.style.removeProperty('transform')
  exitTimer = setTimeout(() => {
    modal.close()
    content.replaceChildren()
    modal.classList.remove('leaving')
  }, reducedMotion.matches ? 0 : 210)
}

function actions(t) {
  if (role === 2 && t.state < 2) return `<form id="assign" data-id="${t.id}">
    <label>Исполнитель<select name="worker">${options(workers,t.worker)}</select></label>
    <div class="pair"><label>Срок<input type="date" name="deadline" value="${t.deadline || ''}" required></label>
    <label>Приоритет<select name="priority">${options(['Обычный','Высокий','Срочный'], t.priority)}</select></label></div>
    <label>Комментарий или причина отказа<textarea required name="note" maxlength="180" placeholder="Что нужно сделать?"></textarea></label>
    <button class="primary">Назначить исполнителя</button><button name="reject" formnovalidate>Отклонить заявку</button></form>`
  if (role === 3 && t.worker === worker && t.state < 2) return `<form id="resolve" data-id="${t.id}">
    <label>Комментарий<textarea required name="note" maxlength="180" placeholder="Что сделано?"></textarea></label>
    ${t.state === 1 ? fileInput('Фото после ремонта') : ''}
    <button class="primary">${t.state ? 'Отметить решенной' : 'Взять в работу'}</button></form>`
  if (role < 2 && t.owner !== role && t.state < 2) {
    const active = supports.has(`${role}/${t.id}`)
    return `<button class="primary support" data-support="${t.id}" aria-pressed="${active}">${icon(active ? 'check' : 'heart',20)} ${active ? 'Вы поддержали' : 'У меня тоже'} · ${t.votes}</button>`
  }
  return ''
}
function detail(t) {
  const step = t.state === 2 ? 3 : t.state === 1 ? 2 : t.worker != null ? 1 : 0
  const tracker = t.state === 3 ? '' : `<ol class="tracker">${['Создана','Назначена','В работе','Решена'].map((s,i) =>
    `<li class="${step>=i ? 'passed' : ''}" ${step===i ? 'aria-current="step"' : ''}>${s}</li>`).join('')}</ol>`
  const comparison = t.after ? `<div class="compare"><img src="${t.after}" alt="После ремонта"><img class="before" src="${photo(t)}" alt="До ремонта"><input type="range" aria-label="Сравнить фото до и после" value="50"></div>
  <div class="pair captions"><span>До</span><span>После</span></div>` : `<img class="large" src="${photo(t)}" alt="${text(t.title)}">`
  sheet(`Заявка №${t.id}`, `${comparison}
    <div class="ticket-heading">${statusText(t)} · ${categories[t.cat]} · ${t.votes} поддержали</div>
    <h2>${text(t.title)}</h2><button class="place" data-locate="${t.id}">${icon('pin',17)} ${text(locationName(t))}</button>
    ${tracker}
    ${t.description ? `<p>${text(t.description)}</p>` : ''}
    ${t.worker != null ? `<p>${workers[t.worker]}${t.deadline ? ' · до ' + t.deadline.split('-').reverse().join('.') : ''}${t.priority != null ? ' · ' + ['Обычный','Высокий','Срочный'][t.priority] + ' приоритет' : ''}</p>` : ''}
    ${t.note ? `<blockquote>${text(t.note)}</blockquote>` : ''}
    <div id="actions">${actions(t)}</div>`)
}

function fileInput(label) {
  return `<label>${label}<input type="file" accept="image/*" name="photo" required></label>
    <small>Только фото поломки без лиц и личных данных.</small>`
}

function create(cat) {
  const building = Math.max(0,selectedBuilding)
  sheet('Новая заявка', `<form id="create">
    ${fileInput('Снять или выбрать фото')}
    <label>Категория<select name="cat"><option value="" disabled ${cat ? '' : 'selected'}>Выберите категорию</option>${catOptions(cat)}</select></label>
    <div class="pair"><label>Корпус<select name="building">${options(buildings,building)}</select></label>
    <label>Этаж<select name="floor" ${building === 3 ? 'disabled' : ''}><option value="0" disabled ${building === 3 ? 'selected' : ''}>На улице</option>${[1,2,3].map(f => option(f,f,building===3 ? 0 : floor || 2)).join('')}</select></label></div>
    <label>Место<input name="place" required maxlength="55" placeholder="Например, коридор у кабинета 24"></label>
    <label>Что случилось?<textarea name="title" required maxlength="120" placeholder="Коротко опишите проблему"></textarea></label>
    <button class="primary">Отправить заявку ${icon('arrow',20)}</button>
    <small>Прототип: фото и заявки видны только в этой вкладке до перезагрузки.</small></form>`)
  $('#create [name=cat]').required = true
}

function profile() {
  page.innerHTML = `<section class="profiles"><h1>Профиль</h1><p>${names[role]} · ${roles[role]}</p><p>Выберите демо-профиль</p>
    ${roles.slice(0,3).map((r,i) => `<button class="row" data-role="${i}"><i class="initial">${names[i][0]}</i><span><b>${names[i]}</b><small>${r}</small></span>${icon(i===role?'check':'right',19)}</button>`).join('')}
    ${workers.map((name,i) => `<button class="row" data-role="3" data-worker="${i}"><i class="initial">${name[0]}</i><span><b>${name}</b><small>Исполнитель</small></span>${icon(role===3 && i===worker?'check':'right',19)}</button>`).join('')}
    <small>Данные тестовые. Изменения видны до перезагрузки страницы.</small></section>`
}

function notifications() {
  const list = updates.filter(forMe)
  sheet('Уведомления', list.map(u => `<button class="row" data-detail="${u.id}"><span><b>${text(find(u.id).title)}</b><small>${text(u.message)}</small></span>${icon('right',18)}</button>`).join('') || '<p>Новых уведомлений нет</p>')
  list.forEach(u => { u.read = true })
  renderChrome()
}

function support(t) {
  const key = `${role}/${t.id}`
  if (supports.has(key)) { supports.delete(key); t.votes-- }
  else { supports.add(key); t.votes++ }
  $('#actions').innerHTML = actions(t)
  $('.ticket-heading').innerHTML = `${statusText(t)} · ${categories[t.cat]} · ${t.votes} поддержали`
  $('.support').focus({preventScroll:true})
  if (!reducedMotion.matches) $('.support').animate([{transform:'scale(.95)'},{transform:'scale(1.02)'},{transform:'scale(1)'}],240)
  render()
}

function localPhoto(file) {
  if (!file?.size || !file.type.startsWith('image/') || file.size > 15 * 1024 * 1024) {
    content.querySelector('input[type=file]').setCustomValidity('Выберите фото до 15 МБ')
    content.querySelector('input[type=file]').reportValidity()
    return null
  }
  return URL.createObjectURL(file)
}

document.addEventListener('submit', event => {
  event.preventDefault()
  const form = event.target
  const data = Object.fromEntries(new FormData(form))
  if(form.id==='filters'){
    statusFilter=data.status
    category=data.category
    selectedBuilding=Number(data.block)
    levelFilter=selectedBuilding===3 ? 0 : Number(data.level)
    closeSheet()
    render()
    $('#results').scrollTop=0
    return
  }
  for (const field of form.querySelectorAll('textarea, input[type=text], input:not([type])')) {
    if (!field.value.trim()) {
      field.setCustomValidity('Заполните поле')
      field.reportValidity()
      return
    }
  }
  let message
  if (form.id === 'create') {
    const image = localPhoto(data.photo)
    if (!image) return
    const id = tickets[0].id + 1
    tickets.unshift({id, image, owner:role, cat:data.cat, title:data.title.trim(), place:data.place.trim(), building:+data.building, floor:+data.floor || 0, votes:0, state:0})
    updates.unshift({role:2,id,message:'Поступила новая заявка.'})
    message = `Заявка №${id} создана`
    go('mine')
  } else {
    const t = find(form.dataset.id)
    if (form.id === 'assign') {
      if (event.submitter?.name === 'reject') {
        t.state = 3
        message = 'Заявка отклонена'
      } else {
        t.worker = Number(data.worker)
        t.deadline = data.deadline
        t.priority = Number(data.priority)
        message = 'Исполнитель назначен'
        updates.unshift({id:t.id,role:3,worker:t.worker,message:'Вам назначена работа.'})
      }
    } else if (t.state === 0) {
      t.state = 1
      message = 'Заявка в работе'
    } else {
      const image = localPhoto(data.photo)
      if (!image) return
      t.after = image
      t.state = 2
      message = 'Заявка решена'
    }
    t.note = data.note.trim()
    for (const recipient of [0,1,2]) {
      if (recipient !== role && (recipient === 2 || t.owner === recipient || supports.has(`${recipient}/${t.id}`))) {
        updates.unshift({id:t.id, role:recipient, message:`${message}. ${t.note}`})
      }
    }
    closeSheet()
    render()
  }
  setTimeout(() => toast(message),220)
})

document.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (!button) return
  const d = button.dataset
  if (d.action) ({close:closeSheet, filters:filterSheet, notifications, clear:()=>go(current)})[d.action]()
  if (d.page) go(d.page)
  if (d.role != null) {
    role = +d.role
    if (role === 3) {
      worker = +d.worker
      names[3] = workers[worker].split(' · ')[0]
    }
    go(role < 2 ? 'home' : 'mine')
  }
  if ('new' in d) create(d.new)
  if (d.detail) detail(find(d.detail))
  if (d.support) support(find(d.support))
  if (d.locate) {
    const t = find(d.locate)
    go('model')
    const where = /Столовая/i.test(t.place) ? 5 : /Холл/i.test(t.place) && t.floor===2 ? 6 : 0
    window.dispatchEvent(new CustomEvent('locate',{detail:{level:t.floor<=2?t.floor:0,room:where}}))
    toast(where ? 'Ориентировочный ракурс' : t.floor && t.floor<=2 ? 'Показан этаж, место не размечено' : 'Этого места пока нет в модели')
  }
})
document.addEventListener('input', ({target}) => {
  if (target.setCustomValidity) target.setCustomValidity('')
  if (target.id === 'query') { search = target.value; results() }
  if (target.type === 'range') target.parentNode.style.setProperty('--split',`${target.value}%`)
  if (target.name === 'building') {
    const level = target.form.elements.floor
    level.disabled = target.value === '3'
    level.value = level.disabled ? 0 : 1
  }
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
  const lens=bar.querySelector('i')
  bar.addEventListener('pointermove',event=>{
    if(reducedMotion.matches)return
    const bounds=bar.getBoundingClientRect()
    lens.style.setProperty('--shine',`${100*(event.clientX-bounds.left)/bounds.width}%`)
  })
  bar.addEventListener('click',()=>{
    if(!reducedMotion.matches)lens.classList.add('moving')
  })
  lens.onanimationend=()=>lens.classList.remove('moving')
}
render()
