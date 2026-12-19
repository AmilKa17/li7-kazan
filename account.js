const humanTime=ms=>new Date(ms).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'})
const humanDay=iso=>iso.split('-').reverse().join('.')
const roomFloor=id=>[1,6,7,8,9,10].includes(id)?2:1
let directory=[], requestId=0, saving=false

async function api(path,body,method=body?'POST':'GET'){
  const headers={'X-LI7':'1'}
  if(body&&!(body instanceof FormData)){
    headers['Content-Type']='application/json'
    body=JSON.stringify(body)
  }
  const response=await fetch('/api'+path,{method,headers,body,cache:'no-store'})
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
  requestId++
  if(choices.open)choices.close()
  if(modal.open)modal.close()
  content.replaceChildren()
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
function login(register=false){
  page.innerHTML=`<section class="profiles">
    <h1>${register?'Регистрация ученика':'Вход в ЛИ7 Казань'}</h1>
    <p>${register?'Ученик сообщает о поломках в лицее-интернате №7. Сотрудника, исполнителя и администрацию назначает администрация.':'Сообщите о поломке в лицее-интернате №7 и следите за ремонтом.'}</p>
    <form id="auth" data-mode="${register?'register':'login'}">
      ${register?'<label>Имя<input name="name" autocomplete="given-name" maxlength="50" required></label>':''}
      <label>Логин<input name="login" placeholder="${register?'От 3 символов':'Ваш логин'}" required minlength="3" maxlength="40" autocomplete="username" autocapitalize="none" spellcheck="false"></label>
      <div class="password-field"><label for="pass">Пароль</label><input id="pass" name="password" type="password" placeholder="${register?'Минимум 8 символов':'Ваш пароль'}" minlength="8" maxlength="128" autocomplete="${register?'new-password':'current-password'}" required>
      <button id="reveal" type="button" aria-label="Показать пароль" aria-pressed="false">${icon('eye',21)}</button></div>
      <p id="auth-error" role="alert"></p>
      <button class="primary">${register?'Создать аккаунт ученика':'Войти в лицей'}</button>
      <button type="button" class="link" id="change-auth">${register?'У меня есть аккаунт':'Зарегистрироваться'}</button>
    </form></section>`
  $('#change-auth').onclick=()=>login(!register)
  $('#reveal').onclick=()=>{
    const visible=$('#pass').type==='password'
    $('#pass').type=visible?'text':'password'
    $('#reveal').setAttribute('aria-pressed',visible)
  }
}
async function sync(quiet=false){
  const seq=++requestId
  const data=await api('/state')
  if(seq!==requestId)return
  const changed=user&&user.id!==data.user.id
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
}
function profile(){
  page.innerHTML=`<section class="profiles"><h1>Аккаунт ЛИ7</h1>
    <div class="identity"><i class="initial">${text(user.name[0].toUpperCase())}</i><span><b>${text(user.name)}</b><small>${roles[role]}${user.job?' · '+text(user.job):''}</small></span></div>
    ${role===3?`<p>${user.cats.map(c=>categories[c]).join(', ')}<br>${user.zones.map(i=>buildings[i]).join(', ')} · ${user.level?user.level+' этаж':'все этажи'}</p>`:''}
    ${role===2?`<button class="row" data-tool="report">${icon('chart')}<span><b>Аналитика лицея</b><small>Статистика, отзывы, Excel и PDF</small></span>${icon('right',17)}</button>
      <button class="row" data-tool="users">${icon('user')}<span><b>Учетные записи</b><small>Роли учеников, сотрудников и исполнителей</small></span>${icon('right',17)}</button>`:''}
    <button class="row" data-page="mine">${icon('mine')}<span><b>${sectionName()}</b><small>Всего: ${myList().length}</small></span>${icon('right',17)}</button>
    <button class="row" data-tool="album">${icon('album')}<span><b>Галерея лицея</b><small>Холл, столовая, классы и шкафчики</small></span>${icon('right',17)}</button>
    <button class="row" data-tool="exit">Выйти из аккаунта</button></section>`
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
  sheet('Учетные записи ЛИ7',directory.map(u=>`<button class="row" data-edit="${u.id}" ${u.id===user.id?'disabled':''}>
    <span><b>${text(u.name)} · ${text(u.login)}</b><small>${roles[u.role]} ${u.enabled?'':'· Отключен'}</small></span>${icon('right',17)}</button>`).join(''))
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
async function analytics([from,to]=range('month')){
  const query=new URLSearchParams({from,to})
  const data=await api(`/admin/report?${query}`)
  const labels={created:'Поступило',solved:'Решено',rejected:'Отклонено',hours:'Время, ч',onTime:'В срок, %',rating:'Оценка из 5'}
  sheet('Аналитика лицея',`
    <div class="levels">${[['day','День'],['week','7 дней'],['month','Месяц'],['year','Год']].map(([key,label])=>`<button data-range="${key}">${label}</button>`).join('')}</div>
    <form id="dates"><div class="pair"><label>С<input name="from" type="date" value="${from}" required></label><label>По<input name="to" type="date" value="${to}" required></label></div>
    <button class="primary">Показать отчет</button></form>
    <div class="exports">${['xlsx','pdf'].map(f=>`<a href="/api/admin/report?${query}&format=${f}" download>Скачать ${f==='xlsx'?'Excel':'PDF'}</a>`).join('')}</div>
    <div class="metrics">${Object.entries(labels).map(([k,label])=>`<div><small>${label}</small><b>${data.period[k]??'нет данных'}</b>
      <small>Было: ${data.previous[k]??'нет данных'}</small></div>`).join('')}</div>
    <p>Сравнение с предыдущим периодом той же длины. Просрочено сейчас: ${data.overdue}.</p>
    ${bars('Категории',data.categories)}${bars('Частые места',data.places.slice(0,8))}
    <h3>Исполнители</h3>${data.staff.map(s=>`<p><b>${text(s.name)}</b> · сейчас ${s.load} · решено ${s.solved} · ${s.rating??'нет оценок'}</p>`).join('')}
    <h3>Отзывы · ${data.reviews.length}</h3>${data.reviews.map(r=>`<button class="row" data-detail="${r.ticket}"><span>
      <b>№${r.ticket} · ${text(r.name)} · ${r.score}/5</b><small>${r.problem?'Нужна проверка':'Подтверждено'} · ${text(r.comment)}</small></span>${icon('right',16)}</button>`).join('')}
    <details><summary>Поступили или закрыты · ${data.tickets.length}</summary>${data.tickets.map(([id,title])=>`<button class="row" data-detail="${id}">№${id} · ${text(title)}</button>`).join('')}</details>`)
  modal.classList.add('wide')
}

document.addEventListener('click',async event=>{
  const button=event.target.closest('button')
  if(!button||!user)return
  const d=button.dataset
  try{
    if(d.tool==='album')showGallery(walkIndex)
    if(d.tool==='exit'){await api('/logout',{});signOut()}
    if(d.tool==='users')await users()
    if(d.edit)editUser(d.edit)
    if(d.tool==='report'||d.range)await analytics(range(d.range||'month'))
    if(d.tool==='support'){
      const ticket=find(d.id)
      button.disabled=true
      await api(`/tickets/${ticket.id}/support`,{support:!ticket.supported})
      await sync(true)
      if(modal.open&&button.isConnected)detail(find(d.id))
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
    closeSheet();render();$('#results').scrollTop=0
    return
  }
  saving=true
  if(event.submitter)event.submitter.disabled=true
  try{
    if(form.id==='auth'){
      await api('/auth/'+form.dataset.mode,values)
      await sync()
    }else if(form.id==='dates')await analytics([values.from,values.to])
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
