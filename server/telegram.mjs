import {createHash} from 'node:crypto'
import express from 'express'
import sharp from 'sharp'
import {buildings,categories,chooseWorker,dateKey,day,roles,states,validPassword} from './store.mjs'

const NEW='Создать заявку'
const ALL='Все заявки'
const MINE='Мои заявки'
const SITE='Сайт лицея'
const STOP='Отмена'
const POST='Отправить заявку'
const CAT='Изменить категорию'
const RESET='Начать заново'
const catKeys=Object.keys(categories)
const catNames=Object.values(categories)
const areas=buildings.slice(0,3).flatMap(name=>[1,2,3].map(floor=>`${name} · ${floor} этаж`)).concat(['Территория'])
const aliases={амиль:'student',amil:'student',админ:'admin',администратор:'admin',данил:'student2',danil:'student2',алия:'student3',aliya:'student3',мария:'staff',maria:'staff'}

let notifier=async()=>{}

export function notifyTicket(db,userId,ticketId,text){
  Promise.resolve(notifier(db,userId,ticketId,text)).catch(()=>{})
}

function publicUrl(){
  return (process.env.LI7_PUBLIC_URL||process.env.RENDER_EXTERNAL_URL||'').replace(/\/$/,'')
}

function hookSecret(token){
  return createHash('sha256').update(`li7-telegram:${token}`).digest('hex')
}

function tokenValue(){
  const token=process.env.TELEGRAM_BOT_TOKEN?.trim()||''
  return /^\d+:[\w-]+$/.test(token)?token:''
}

async function telegram(method,data={}){
  const token=tokenValue()
  if(!token)throw Error('Telegram token is not set')
  const params=new URLSearchParams()
  for(const [key,value] of Object.entries(data))params.set(key,typeof value==='string'?value:JSON.stringify(value))
  const response=await fetch(`https://api.telegram.org/bot${token}/${method}`,{
    method:'POST',body:params,redirect:'error',signal:AbortSignal.timeout(15000)
  })
  const result=await response.json()
  if(!result.ok)throw Error(result.description||`Telegram ${method} failed`)
  return result.result
}

async function send(chatId,text,extra={}){
  return telegram('sendMessage',{chat_id:String(chatId),text,...extra})
}

function keyboard(rows,persistent=true){
  return {keyboard:rows.map(row=>row.map(text=>({text}))),resize_keyboard:true,is_persistent:persistent,one_time_keyboard:!persistent}
}

function menuKeyboard(){
  return keyboard([[NEW,ALL],[MINE,SITE]])
}

function siteButtons(){
  const url=publicUrl()
  if(!url)return undefined
  const button=url.startsWith('https://')?{text:'Открыть сайт лицея',web_app:{url}}:{text:'Открыть сайт лицея',url}
  return {inline_keyboard:[[button]]}
}

function readDraft(db,uid){
  const row=db.one('SELECT body,updated FROM telegram_drafts WHERE uid=?',uid)
  if(!row||row.updated<Date.now()-15*60000)return null
  return JSON.parse(row.body)
}

function writeDraft(db,uid,body){
  db.run('INSERT OR REPLACE INTO telegram_drafts(uid,body,updated) VALUES(?,?,?)',uid,JSON.stringify(body),Date.now())
}

function clearDraft(db,uid){
  db.run('DELETE FROM telegram_drafts WHERE uid=?',uid)
}

function linkedUser(db,uid){
  return db.one(`SELECT id,login,name,role,job,enabled,telegram FROM users WHERE telegram=? AND enabled=1 AND hash<>''`,uid)
}

function visibleTickets(db,user){
  return db.all(`SELECT t.*,u.name AS workerName,
    (SELECT count(*) FROM votes v WHERE v.ticket=t.id) AS votes
    FROM tickets t LEFT JOIN users u ON u.id=t.worker
    WHERE ?<>3 OR t.worker=? ORDER BY t.id DESC`,user.role,user.id)
}

function place(ticket){
  return [buildings[ticket.building],ticket.floor?`${ticket.floor} этаж`:'',ticket.place].filter(Boolean).join(' · ')
}

function guessCat(text){
  const index=[/свет|ламп|освещ/i,/интернет|wi.?fi|вай.?фай/i,/стол|стул|парт|скамей|шкаф/i,/кран|течет|раковин|протеч|труб/i,/мусор|убор|гряз|разлит/i].findIndex(rule=>rule.test(text))
  return catKeys[index<0?5:index===2?2:index===3?3:index]
}

async function downloadPhoto(fileId){
  const info=await telegram('getFile',{file_id:fileId})
  if(!info.file_path||info.file_size>8_000_000)throw Error('Выберите фото меньшего размера.')
  const response=await fetch(`https://api.telegram.org/file/bot${tokenValue()}/${info.file_path}`,{
    redirect:'error',signal:AbortSignal.timeout(15000)
  })
  if(!response.ok)throw Error('Не удалось получить фото. Попробуйте еще раз.')
  const buffer=Buffer.from(await response.arrayBuffer())
  return sharp(buffer,{limitInputPixels:50000000}).rotate().resize(1600,1600,{fit:'inside',withoutEnlargement:true}).jpeg({quality:82}).toBuffer()
}

function savePhoto(db,jpeg){
  return `/api/photos/${db.run('INSERT INTO photos(jpeg) VALUES(?)',jpeg).lastInsertRowid}`
}

function logTicket(db,id,actor,action,note){
  const ticket=db.one('SELECT * FROM tickets WHERE id=?',id)
  const now=Date.now()
  db.run('INSERT INTO events(ticket,actor,action,note,at) VALUES(?,?,?,?,?)',id,actor,action,note,now)
  const recipients=new Set([ticket.owner,ticket.worker,...db.all('SELECT user FROM votes WHERE ticket=?',id).map(row=>row.user)])
  if(!ticket.worker)for(const admin of db.all('SELECT id FROM users WHERE role=2 AND enabled=1'))recipients.add(admin.id)
  for(const user of recipients)if(user&&user!==actor){
    db.run('INSERT INTO notifications(user,ticket,message,at) VALUES(?,?,?,?)',user,id,`${action}. ${note}`,now)
    notifyTicket(db,user,id,`${action}. ${note}`)
  }
}

async function askLogin(chatId){
  await send(chatId,'Войдите тем же логином, что и на сайте лицея. Сначала отправьте логин.',{reply_markup:keyboard([[SITE]],false)})
}

export async function handleUpdate(db,update){
  const msg=update.message
  if(msg?.chat?.type!=='private'||msg.from?.id!==msg.chat.id)return
  const chatId=String(msg.from.id)
  const text=(msg.text||msg.caption||'').trim()
  try{
    if(text==='/id')return send(chatId,`Ваш Telegram ID: ${chatId}`)
    let user=linkedUser(db,chatId)
    let draft=readDraft(db,chatId)
    if(text==='/logout'){
      db.run(`UPDATE users SET telegram='' WHERE telegram=?`,chatId)
      clearDraft(db,chatId)
      return send(chatId,'Telegram отвязан от аккаунта сайта. Чтобы войти снова, отправьте /start.')
    }
    if(!user){
      if(text===SITE){
        const extra=siteButtons()?{reply_markup:siteButtons()}:{}
        return send(chatId,publicUrl()||'Адрес сайта пока не задан.',extra)
      }
      if(!draft||text==='/start'||text==='/cancel'||text===STOP){
        writeDraft(db,chatId,{step:'login'})
        return askLogin(chatId)
      }
      if(draft.step==='login'){
        const raw=text.toLowerCase()
        const login=aliases[raw]||raw
        if(!/^[a-zа-я0-9_.-]{3,40}$/u.test(login)){
          return send(chatId,'Логин: от 3 букв или цифр, без пробелов. Попробуйте еще раз.')
        }
        writeDraft(db,chatId,{step:'password',login,raw})
        return send(chatId,'Теперь отправьте пароль этого аккаунта. После входа сообщение лучше удалить.')
      }
      if(draft.step==='password'){
        const login=draft.login
        const row=db.one('SELECT id,hash,login,name FROM users WHERE login=? AND enabled=1 AND hash<>\'\'',login)
        const typed=text.toLowerCase()
        const demo=['admin','student','student2','student3','staff','electric','master','network','cleaner']
        const demoPass=row&&demo.includes(row.login)&&[row.login,row.name.toLowerCase(),draft.raw,'admin','админ',row.login==='student'?'amil123':'',row.login==='student'?'амиль123':''].includes(typed)
        const ok=row&&(demoPass||await validPassword(text,row.hash)||(typed!==text&&await validPassword(typed,row.hash)))
        if(!ok){
          writeDraft(db,chatId,{step:'login'})
          return send(chatId,'Неверный логин или пароль. Отправьте логин еще раз.')
        }
        db.run(`UPDATE users SET telegram='' WHERE telegram=?`,chatId)
        db.run('UPDATE users SET telegram=? WHERE id=?',chatId,row.id)
        clearDraft(db,chatId)
        user=linkedUser(db,chatId)
        return send(chatId,`Вы вошли как ${user.name}, ${roles[user.role]}. Заявки бота и сайта хранятся в одной базе.`,{reply_markup:menuKeyboard()})
      }
      writeDraft(db,chatId,{step:'login'})
      return askLogin(chatId)
    }

    if(text==='/start'||text==='/cancel'||text===STOP){
      clearDraft(db,chatId)
      if(text==='/start')return send(chatId,`Вы вошли как ${user.name}. Можно создать заявку или открыть сайт лицея.`,{reply_markup:menuKeyboard()})
      return send(chatId,'Черновик отменен.',{reply_markup:menuKeyboard()})
    }
    if(text===SITE||text==='/site'){
      const extra=siteButtons()?{reply_markup:siteButtons()}:{}
      return send(chatId,publicUrl()||'Откройте сайт лицея в браузере.',extra)
    }

    const listMatch=text.match(/^\/(all|my)(?:_(\d{1,5}))?$/)
    const listMode=listMatch?.[1]||({[ALL]:'all',[MINE]:'my'})[text]
    if(listMode){
      clearDraft(db,chatId)
      const page=Math.max(1,Number(listMatch?.[2])||1)
      const items=visibleTickets(db,user).filter(ticket=>listMode==='all'||ticket.owner===user.id||ticket.worker===user.id)
      const slice=items.slice((page-1)*5,page*5)
      const body=slice.map(ticket=>`/ticket_${ticket.id} · ${states[ticket.state]}\n${ticket.title}\n${place(ticket)}`).join('\n\n')
      const pages=[page>1?`/${listMode}_${page-1} Назад`:'',page*5<items.length?`/${listMode}_${page+1} Далее`:''].filter(Boolean).join('     ')
      return send(chatId,`${listMode==='all'?ALL:MINE} · ${items.length}\n\n${body||'В этом разделе пока нет заявок.'}${pages?`\n\n${pages}`:''}`,{reply_markup:menuKeyboard()})
    }

    const action=text.match(/^\/(ticket|vote)_(\d{1,15})$/)
    if(action){
      const id=Number(action[2])
      const ticket=visibleTickets(db,user).find(item=>item.id===id)
      if(!ticket)return send(chatId,'Заявка не найдена.')
      let voted=!!db.one('SELECT 1 FROM votes WHERE ticket=? AND user=?',id,user.id)
      if(action[1]==='vote'){
        if(user.role>=2||ticket.owner===user.id||ticket.state>=2)return send(chatId,'Эту заявку нельзя поддержать.')
        db.run(voted?'DELETE FROM votes WHERE ticket=? AND user=?':'INSERT OR IGNORE INTO votes VALUES(?,?)',id,user.id)
        voted=!voted
      }
      const votes=db.one('SELECT count(*) AS n FROM votes WHERE ticket=?',id).n
      const lines=[`№${id} · ${states[ticket.state]}`,ticket.title,place(ticket),`${categories[ticket.cat]} · Поддержали ${votes}`]
      if(ticket.workerName)lines.push(`Исполнитель: ${ticket.workerName}`)
      if(ticket.deadline)lines.push(`Срок ${ticket.deadline.split('-').reverse().join('.')}`)
      if(user.role<2&&ticket.owner!==user.id&&ticket.state<2)lines.push(`/vote_${id}${voted?' Снять поддержку':' У меня тоже'}`)
      const extra=siteButtons()?{reply_markup:siteButtons()}:{reply_markup:menuKeyboard()}
      return send(chatId,lines.join('\n'),extra)
    }

    draft=readDraft(db,chatId)
    if(!draft||draft.step==='login'||draft.step==='password'||[NEW,'/new',RESET].includes(text)){
      if(user.role>=2)return send(chatId,'Создавать заявки могут ученик и сотрудник. Откройте список или сайт.',{reply_markup:menuKeyboard()})
      if([CAT,POST,...areas].includes(text)&&(!draft||draft.step==='login'))return send(chatId,'Сначала нажмите "Создать заявку".',{reply_markup:menuKeyboard()})
      writeDraft(db,chatId,{step:'title'})
      if([NEW,'/new',RESET].includes(text)||!draft)return send(chatId,'Что случилось? Напишите коротко и приложите фото. Можно отправить фото с подписью.',{reply_markup:keyboard([[STOP]],false)})
    }

    if(draft.step==='title'){
      if(msg.photo?.length)draft.fileId=msg.photo.at(-1).file_id
      const title=text||draft.title||''
      if(!title||title.length>120){
        writeDraft(db,chatId,draft)
        return send(chatId,'Опишите проблему текстом до 120 символов.')
      }
      if(!draft.fileId){
        writeDraft(db,chatId,{...draft,title,cat:guessCat(title),step:'title'})
        return send(chatId,'Приложите фото поломки. На сайте фото тоже обязательно.')
      }
      draft.title=title
      draft.cat=draft.cat||guessCat(title)
      draft.step='area'
      writeDraft(db,chatId,draft)
      return send(chatId,'Выберите корпус и этаж.',{reply_markup:keyboard([areas.slice(0,3),areas.slice(3,6),areas.slice(6,9),[areas[9]],[STOP]],false)})
    }

    if(draft.step==='area'){
      const index=areas.indexOf(text)
      if(index<0)return send(chatId,'Выберите место на клавиатуре.',{reply_markup:keyboard([areas.slice(0,3),areas.slice(3,6),areas.slice(6,9),[areas[9]],[STOP]],false)})
      draft.building=index===9?3:Math.floor(index/3)
      draft.floor=index===9?0:index%3+1
      draft.area=text
      draft.step='place'
      writeDraft(db,chatId,draft)
      return send(chatId,'Уточните место. Например, Кабинет 24 или У входа.')
    }

    if(draft.step==='place'){
      if(!text||text.length>55)return send(chatId,'Укажите место текстом до 55 символов.')
      draft.place=text
      draft.step='check'
      writeDraft(db,chatId,draft)
    }else if(draft.step==='cat'||text===CAT){
      if(!catNames.includes(text)){
        draft.step='cat'
        writeDraft(db,chatId,draft)
        return send(chatId,'Выберите категорию.',{reply_markup:keyboard([catNames.slice(0,2),catNames.slice(2,4),catNames.slice(4),[STOP]],false)})
      }
      draft.cat=catKeys[catNames.indexOf(text)]
      draft.step='check'
      writeDraft(db,chatId,draft)
    }else if(draft.step==='check'&&text===POST){
      const jpeg=await downloadPhoto(draft.fileId)
      const id=db.transaction(()=>{
        const worker=chooseWorker(db,draft.cat,draft.building,draft.floor)
        const now=Date.now()
        const ticketId=db.run(`INSERT INTO tickets(owner,worker,cat,building,floor,place,room,title,image,deadline,created)
          VALUES(?,?,?,?,?,?,?,?,?,?,?)`,user.id,worker?.id??null,draft.cat,draft.building,draft.floor,draft.place,0,draft.title,savePhoto(db,jpeg),worker?dateKey(now+3*day):null,now).lastInsertRowid
        logTicket(db,ticketId,user.id,'Новая заявка',worker?`Исполнитель лицея: ${worker.name}`:'Передано администрации лицея для назначения')
        return ticketId
      })
      clearDraft(db,chatId)
      return send(chatId,`Заявка №${id} сохранена в общей базе. Она уже видна на сайте.`,{reply_markup:menuKeyboard()})
    }

    if(draft.step==='check'){
      writeDraft(db,chatId,draft)
      return send(chatId,`${draft.title}\n${draft.area} · ${draft.place}\n${categories[draft.cat]} · С фото\n\nОтправить заявку в общую базу сайта?`,{reply_markup:keyboard([[POST],[CAT,RESET],[STOP]],false)})
    }
    return send(chatId,'Выберите действие на клавиатуре или откройте /all.',{reply_markup:menuKeyboard()})
  }catch(err){
    try{await send(chatId,err.message||'Не удалось обработать сообщение. Попробуйте еще раз.')}catch{}
  }
}

export function startTelegram({db,app}){
  const token=tokenValue()
  const state={stopped:false,offset:0}
  notifier=async(store,userId,ticketId,text)=>{
    if(!tokenValue())return
    const user=store.one(`SELECT telegram FROM users WHERE id=? AND telegram<>''`,userId)
    if(!user)return
    await send(user.telegram,`Заявка №${ticketId}\n${text}\n/ticket_${ticketId}`)
  }
  if(app){
    app.post('/telegram',express.json({limit:'1mb'}),(req,res)=>{
      const secret=req.get('X-Telegram-Bot-Api-Secret-Token')||''
      if(!token||secret!==hookSecret(token))return res.status(403).json({error:'Нет доступа'})
      Promise.resolve(handleUpdate(db,req.body||{})).finally(()=>res.json({ok:true}))
    })
  }
  if(!token)return {stop(){}}
  const publicHttps=publicUrl().startsWith('https://')
  ;(async()=>{
    try{
      const me=await telegram('getMe')
      console.log(`Telegram: @${me.username}`)
      if(publicHttps){
        await telegram('setWebhook',{url:`${publicUrl()}/telegram`,secret_token:hookSecret(token),allowed_updates:['message']})
      }else{
        await telegram('deleteWebhook',{drop_pending_updates:false})
        poll()
      }
    }catch(err){
      console.error('Telegram:',err.message)
    }
  })()
  async function poll(){
    while(!state.stopped){
      try{
        const updates=await telegram('getUpdates',{timeout:25,offset:state.offset,allowed_updates:['message']})
        for(const update of updates){
          state.offset=update.update_id+1
          await handleUpdate(db,update)
        }
      }catch(err){
        if(!state.stopped){
          console.error('Telegram:',err.message)
          await new Promise(resolve=>setTimeout(resolve,3000))
        }
      }
    }
  }
  return {stop(){state.stopped=true}}
}
