const humanTime=ms=>new Date(ms).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'})
const humanDay=iso=>iso.split('-').reverse().join('.')
const roomFloor=id=>[1,6,7,8,9,10,14].includes(id)?2:1
let directory=[], requestId=0, saving=false, previousState

async function api(path,body,method=body?'POST':'GET'){
  const headers={'X-LI7':'1'}
  if(body&&!(body instanceof FormData)){
    headers['Content-Type']='application/json'
    body=JSON.stringify(body)
  }
  const response=await fetch('/api'+path,{method,headers,body,cache:'no-store',credentials:'same-origin'})
  if(response.status===401&&user) signOut()
  if(!response.headers.get('Content-Type')?.includes('application/json'))throw Error('Нужен сервер ЛИ7. Запустите npm start.')
  const data=await response.json()
  if(!response.ok)throw Error(data.error)
  return data
}
function showError(e){
  const el=modal.open?$('#form-error'):$('#auth-error')
  if(el)el.textContent=e.message
  else toast(e.message)
}
function signOut(){
  previousState=null
  requestId++
  if(choices.open)choices.close()
  if(modal.open)modal.close()
  content.replaceChildren()
  rowPool.clear();listMotion.clear();renderChrome.role=null;profile.view=null;profile.key=''
  user=null
  role=-1
  tickets=[];workers=[];updates=[];directory=[]
  current='home'
  document.body.classList.add('guest')
  document.body.dataset.tab='home'
  $('main').inert=false
  window.dispatchEvent(new Event('tickets-changed'))
  login()
}
function login(){
  page.innerHTML=`<section class="profiles">
    <h1>Вход в ЛИ7 Казань</h1>
    <p>Сообщите о поломке в лицее-интернате №7 и следите за ремонтом. Аккаунт ученика выдает администрация.</p>
    <form id="auth" data-mode="login">
      <label>Логин<input name="login" list="login-accounts" placeholder="admin" required minlength="3" maxlength="40" autocomplete="username" autocapitalize="none" spellcheck="false"></label>
      <datalist id="login-accounts"></datalist>
      <label>Аккаунт<select id="login-pick" aria-label="Аккаунт"><option value="" selected>Выберите имя</option></select></label>
      <div class="password-field"><label for="pass">Пароль</label><input id="pass" name="password" type="password" placeholder="Введите пароль" minlength="4" maxlength="128" autocomplete="current-password" required>
      <button id="reveal" type="button" aria-label="Показать пароль" aria-pressed="false">${icon('eye',21)}</button></div>
      <p id="auth-error" role="alert"></p>
      <button class="primary">Войти в лицей</button>
    </form></section>`
  $('#reveal').onclick=()=>{
    const visible=$('#pass').type==='password'
    $('#pass').type=visible?'text':'password'
    $('#reveal').setAttribute('aria-pressed',visible)
  }
  $('#login-pick').onchange=()=>{
    const login=$('#auth [name=login]')
    if($('#login-pick').value)login.value=$('#login-pick').value
  }
  fillLoginNames()
}
async function fillLoginNames(){
  const list=$('#login-accounts')
  const pick=$('#login-pick')
  if(!list||!pick)return
  try{
    const people=await api('/accounts')
    if(!pick.isConnected)return
    list.replaceChildren()
    pick.replaceChildren(new Option('Выберите имя',''))
    for(const person of people){
      const role=person.job||roles[person.role]||''
      const label=role?`${person.name} · ${role}`:person.name
      list.append(new Option(label,person.login))
      pick.add(new Option(label,person.login))
    }
    updateChoices($('#auth'))
  }catch(e){showError(e)}
}
async function sync(quiet=false){
  const seq=++requestId
  const data=await api('/state')
  if(seq!==requestId)return
  if(!window.demoState){
    const snapshot=JSON.stringify(data)
    if(quiet&&snapshot===previousState)return
    previousState=snapshot
  }
  const changed=user&&user.id!==data.user.id
  if(changed){rowPool.clear();listMotion.clear()}
  user=data.user
  role=user.role
  today=data.today
  tickets=data.tickets
  updates=data.updates
  workers=data.workers
  document.body.classList.remove('guest')
  if(changed||!quiet)go(changed?'home':current)
  else{
    renderChrome()
    if($('#results')&&current!=='model'){
      const pos=$('#results').scrollTop
      results()
      $('#results').scrollTop=pos
    }
  }
  window.dispatchEvent(new Event('tickets-changed'))
  requestAnimationFrame(()=>requestAnimationFrame(warmProfile))
}
const osTheme=matchMedia('(prefers-color-scheme: dark)')
let themeMode='auto'
try{themeMode=localStorage.getItem('li7-theme')||'auto'}catch{}
function applyTheme(){
  const night=themeMode==='night'||themeMode==='auto'&&osTheme.matches
  document.documentElement.dataset.theme=night?'night':'light'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',night?'#141519':'#ffffff')
  document.querySelectorAll('button[data-mode]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.mode===themeMode))
  window.liquid?.refresh()
  window.themeLens?.($(".themes"))
}
osTheme.addEventListener('change',applyTheme)
document.addEventListener('click',e=>{
  const button=e.target.closest('button[data-mode]')
  if(!button)return
  themeMode=button.dataset.mode
  try{localStorage.setItem('li7-theme',themeMode)}catch{}
  applyTheme()
  window.themeLens?.(document.querySelector(".themes"))
})
applyTheme()
function buildProfile(){
  const key=[user.id,role,user.name,user.job,myList().length,themeMode].join('|')
  if(profile.view&&profile.key===key)return
  const wrap=document.createElement('div')
  wrap.innerHTML=`<section class="profiles"><h1>Аккаунт ЛИ7</h1>
    <div class="identity"><i class="initial">${text(user.name[0].toUpperCase())}</i><span><b>${text(user.name)}</b><small>${roles[role]}${user.job?' · '+text(user.job):''}</small></span></div>
    ${role===3?`<p>${user.cats.map(c=>categories[c]).join(', ')}<br>${user.zones.map(i=>buildings[i]).join(', ')} · ${user.level?user.level+' этаж':'все этажи'}</p>`:''}
    ${role===2?`<button class="row" data-tool="report">${icon('chart')}<span><b>Аналитика лицея</b><small>Статистика, отзывы, Excel и PDF</small></span>${icon('right',17)}</button>
      <button class="row" data-tool="users">${icon('user')}<span><b>Учетные записи</b><small>Роли учеников, сотрудников и исполнителей</small></span>${icon('right',17)}</button>`:''}
    <button class="row" data-page="mine">${icon('mine')}<span><b>${sectionName()}</b><small>Всего: ${myList().length}</small></span>${icon('right',17)}</button>
    <button class="row" data-tool="album">${icon('album')}<span><b>Галерея лицея</b><small>Холл, столовая, классы и шкафчики</small></span>${icon('right',17)}</button>
    <button class="row" data-community="vote">${icon('heart')}<span><b>Улучшения лицея</b><small>Голосование за идеи</small></span>${icon('right',17)}</button>
    <button class="row" data-community="heat">${icon('pin')}<span><b>Карта проблем</b><small>Открытые заявки по помещениям</small></span>${icon('right',17)}</button>
    <button class="row" data-community="qr">${icon('camera')}<span><b>QR-коды помещений</b></span>${icon('right',17)}</button>
    <h3 class="theme-label">Оформление</h3>
    <div class="themes" role="group" aria-label="Оформление">
      ${Object.entries({auto:'Система',light:'Светлая',night:'Тёмная'}).map(([m,title])=>`<button data-mode="${m}" aria-pressed="${m===themeMode}">${title}</button>`).join('')}
    </div>
    <button class="row" data-tool="exit">Выйти из аккаунта</button></section>`
  profile.view=wrap.firstElementChild
  profile.key=key
}
function warmProfile(){
  if(!user)return
  buildProfile()
  window.themeLens?.warm?.()
}
function profile(){
  buildProfile()
  if(page.firstElementChild!==profile.view)page.replaceChildren(profile.view)
  profile.view.querySelectorAll('button[data-mode]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.mode===themeMode))
  window.themeLens?.($(".themes"))
}
async function notifications(){
  sheet('Уведомления лицея',updates.map(u=>`<button class="row" data-detail="${u.ticket}"><span>
    <b>${text(find(u.ticket)?.title||'Заявка')} ${u.read?'':'· новое'}</b><small>${text(u.message)}</small>
    <small>${humanTime(u.at)}</small></span>${icon('right',18)}</button>`).join('')||'<p>По лицею пока нет новых сообщений</p>')
  if(updates.length){
    try{await api('/notifications/read',{until:updates[0].id});await sync(true)}catch(e){showError(e)}
  }
}
function actions(t){
  const form=(kind,fields)=>`<form data-ticket="${t.id}" data-task="${kind}" data-revision="${t.revision}">${fields}</form>`
  const comment=label=>`<label>${label}<textarea required maxlength="300" name="note"></textarea></label>`
  if(role===2 && t.review?.problem)return form('reopen',`${comment('Что еще нужно исправить?')}<button class="primary">Открыть повторно</button>`)
  if(t.state===2&&t.own&&!t.review)return form('review',`
    <label>Оцените работу<select name="score" required><option value="">Выберите оценку</option>${[5,4,3,2,1].map(n=>option(n,'★'.repeat(n))).join('')}</select></label>
    <label>Результат<select name="problem"><option value="0">Проблема устранена</option><option value="1">Нужна повторная проверка</option></select></label>
    <label>Отзыв<textarea name="note" maxlength="300"></textarea></label><button class="primary">Отправить отзыв</button>`)
  if(t.state>=2)return ''
  if(role===2)return form('assign',`
    <label>Исполнитель<select name="worker" required><option value="">Назначьте исполнителя лицея</option>${workers.map(w=>option(w.id,`${w.name} · ${w.job}`,t.worker)).join('')}</select></label>
    <div class="pair"><label>Срок<input type="date" name="deadline" min="${today}" value="${t.deadline||''}" required></label>
    <label>Приоритет<select name="priority">${options(['Обычный','Высокий','Срочный'],t.priority)}</select></label></div>
    ${comment('Комментарий или причина отказа')}<button class="primary">Назначить исполнителя</button><button name="reject" formnovalidate>Отклонить заявку</button>`)
  if(role===3&&t.worker===user.id)return form(t.state?'resolve':'start',`
    ${comment('Комментарий исполнителя')}${t.state?fileInput('Фото после ремонта'):''}
    <button class="primary">${t.state?'Отметить поломку решенной':'Взять работу'}</button>`)
  if(role<2&&!t.own)return `<button class="primary support" data-tool="support" data-id="${t.id}" aria-pressed="${!!t.supported}">
    ${icon(t.supported?'check':'heart',20)} ${t.supported?'Вы поддержали':'У меня тоже'} · ${t.votes}</button>`
  return ''
}
async function users(){
  directory=await api('/admin/users')
  sheet('Учетные записи ЛИ7',`<button class="primary" type="button" data-tool="add-student">Добавить ученика</button>
    ${directory.map(u=>`<button class="row" data-edit="${u.id}" ${u.id===user.id?'disabled':''}>
    <span><b>${text(u.name)} · ${text(u.login)}</b><small>${roles[u.role]} ${u.enabled?'':'· Отключен'}</small></span>${icon('right',17)}</button>`).join('')}`)
}
function addStudent(){
  sheet('Новый ученик',`<form id="new-student">
    <label>Имя<input name="name" autocomplete="given-name" maxlength="50" required></label>
    <label>Логин<input name="login" placeholder="От 3 символов" required minlength="3" maxlength="40" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
    <div class="password-field"><label for="new-pass">Пароль</label><input id="new-pass" name="password" type="password" placeholder="Минимум 4 символа" minlength="4" maxlength="128" autocomplete="new-password" required>
    <button id="reveal-new" type="button" aria-label="Показать пароль" aria-pressed="false">${icon('eye',21)}</button></div>
    <button class="primary">Создать аккаунт ученика</button></form>`)
  $('#reveal-new').onclick=()=>{
    const visible=$('#new-pass').type==='password'
    $('#new-pass').type=visible?'text':'password'
    $('#reveal-new').setAttribute('aria-pressed',visible)
  }
}
function confirmExit(){
  sheet('Выход из аккаунта',`<p>Вы точно хотите выйти?</p>
    <button class="primary" type="button" data-tool="exit-confirm">Выйти</button>
    <button class="glass stay" type="button" data-action="close">Остаться</button>`)
}
function editUser(id){
  const u=directory.find(item=>item.id===Number(id))
  const checkboxes=(name,list,selected)=>list.map(([key,title])=>`<label class="choice"><input name="${name}" type="checkbox" value="${key}" ${selected.includes(key)?'checked':''}>${title}</label>`).join('')
  sheet(u.name,`<form id="account" data-id="${id}">
    <label>Роль<select name="role">${options(roles,u.role)}</select></label>
    <label>Должность<input name="job" value="${text(u.job)}" maxlength="60"></label>
    <label>Доступ<select name="enabled">${options(['Отключен','Разрешен'],u.enabled)}</select></label>
    <section id="scope" ${u.role!==3?'hidden':''}>
      <b>Категории</b>${checkboxes('cats',Object.entries(categories).filter(([key])=>key!=='locker'),u.cats)}
      <b>Территория</b>${checkboxes('zones',buildings.map((label,i)=>[i,label]),u.zones)}
      <label>Этаж<select name="level">${options(['Все','1','2','3'],u.level)}</select></label>
      <small>Категория "Другое" идет администратору. Для улицы выберите "Все" этажи.</small>
    </section><button class="primary">Сохранить</button></form>`)
  $('#account [name=role]').onchange=e=>$('#scope').hidden=e.target.value!=='3'
}

function range(key){
  const end=new Date(`${today}T00:00:00Z`)
  const start=new Date(end)
  if(key==='month')start.setUTCDate(1)
  if(key==='year')start.setUTCMonth(0,1)
  if(key==='week')start.setUTCDate(start.getUTCDate()-6)
  return [start.toISOString().slice(0,10),today]
}
function bars(title,rows){
  if(!rows.length)return ''
  return `<h3>${title}</h3>`+rows.map(([label,n])=>`<div class="bar"><span>${text(label)}</span><b>${n}</b>
    <progress max="${rows[0][1]}" value="${n}"></progress></div>`).join('')
}
let reportKey='month'
async function analytics([from,to]=range('month'), key=reportKey){
  reportKey=key
  const query=new URLSearchParams({from,to})
  const data=await api(`/admin/report?${query}`)
  const labels={created:'Поступило',solved:'Решено',rejected:'Отклонено',hours:'Время, ч',onTime:'В срок, %',rating:'Оценка из 5'}
  sheet('Аналитика лицея',`
    <div class="levels glass">${[['day','День'],['week','7 дней'],['month','Месяц'],['year','Год']].map(([key,label])=>`<button data-range="${key}" aria-pressed="${reportKey===key}">${label}</button>`).join('')}</div>
    <form id="dates"><div class="pair"><label>С<input name="from" type="date" value="${from}" required></label><label>По<input name="to" type="date" value="${to}" required></label></div>
    <button class="primary">Показать отчет</button></form>
    <div class="exports">${['xlsx','pdf'].map(f=>`<a href="/api/admin/report?${query}&format=${f}" download>Скачать ${f==='xlsx'?'Excel':'PDF'}</a>`).join('')}</div>
    <div class="metrics">${Object.entries(labels).map(([k,label])=>`<div><small>${label}</small><b>${data.period[k]??'нет данных'}</b>
      <small>Было: ${data.previous[k]??'нет данных'}</small></div>`).join('')}</div>
    ${bars('Категории',data.categories)}${bars('Частые места',data.places.slice(0,8))}
    <h3>Исполнители</h3>${data.staff.map(s=>`<p><b>${text(s.name)}</b> · сейчас ${s.load} · решено ${s.solved} · ${s.rating??'нет оценок'}</p>`).join('')}
    <h3>Отзывы · ${data.reviews.length}</h3>${data.reviews.map(r=>`<button class="row" data-detail="${r.ticket}"><span>
      <b>№${r.ticket} · ${text(r.name)} · ${r.score}/5</b><small>${r.problem?'Нужна проверка':'Подтверждено'} · ${text(r.comment)}</small></span>${icon('right',16)}</button>`).join('')}
    <details class="fold"><summary>Поступили или закрыты · ${data.tickets.length}</summary><div class="fold-body"><div class="fold-inner">${data.tickets.map(([id,title])=>`<button class="row" data-detail="${id}">№${id} · ${text(title)}</button>`).join('')}</div></div></details>`)
  modal.classList.add('wide')
  bindFolds(content)
}

document.addEventListener('click',async event=>{
  const button=event.target.closest('button')
  if(!button||!user)return
  const d=button.dataset
  try{
    if(d.tool==='album')showGallery(walkIndex)
    if(d.tool==='exit')confirmExit()
    if(d.tool==='exit-confirm'){await api('/logout',{});signOut()}
    if(d.tool==='users')await users()
    if(d.tool==='add-student')addStudent()
    if(d.edit)editUser(d.edit)
    if(d.tool==='report'||d.range)await analytics(range(d.range||'month'), d.range||'month')
    if(d.tool==='support'){
      const ticket=find(d.id)
      button.disabled=true
      await api(`/tickets/${ticket.id}/support`,{support:!ticket.supported})
      await sync(true)
      if(modal.open&&button.isConnected&&!modal.classList.contains('leaving')){
        const scroll=content.scrollTop
        detail(find(d.id))
        content.scrollTop=scroll
        if(!reducedMotion.matches)content.querySelector('.support svg')?.animate(
          [{transform:'scale(.64)'},{transform:'scale(1.2)'},{transform:'scale(1)'}],
          {duration:320,easing:'ease-out'})
      }
    }
  }catch(e){showError(e)}finally{button.disabled=false}
})

document.addEventListener('submit',async event=>{
  event.preventDefault()
  if(saving)return
  const form=event.target
  const data=new FormData(form)
  const values=Object.fromEntries(data)
  if(form.id==='filters'){
    statusFilter=values.status;category=values.category;selectedBuilding=Number(values.block)
    levelFilter=selectedBuilding===3?0:Number(values.level)
    const previous=listMotion.before()
    closeSheet();render();$('#results').scrollTop=0
    listMotion.after(previous,1)
    return
  }
  saving=true
  if(event.submitter)event.submitter.disabled=true
  try{
    if(form.id==='auth'){
      await api('/auth/login',values)
      await sync()
    }else if(form.id==='new-student'){
      await api('/admin/users',values)
      await users()
    }else if(form.id==='dates')await analytics([values.from,values.to],'')
    else if(form.id==='account'){
      await api('/admin/users/'+form.dataset.id,{...values,cats:data.getAll('cats'),zones:data.getAll('zones').map(Number)},'PATCH')
      await sync(true)
      await users()
    }else{
      const task=event.submitter?.name==='reject'?'reject':form.dataset.task
      if(form.dataset.revision)data.set('revision',form.dataset.revision)
      const result=await api(form.id==='create'?'/tickets':`/tickets/${form.dataset.ticket}/${task}`,data)
      closeSheet()
      await sync(true)
      if(form.id==='create'&&!form.elements.mx)go('mine')
      toast(result.message)
    }
  }catch(e){showError(e)}finally{
    saving=false
    if(event.submitter)event.submitter.disabled=false
  }
})
login()
sync().catch(e=>{if(e.message!=='Войдите в аккаунт')showError(e)})
setInterval(()=>{
  if(user&&!saving&&!document.hidden&&!modal.open&&!choices.open)sync(true).catch(showError)
},12000)
