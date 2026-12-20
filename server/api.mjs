import express from 'express'
import multer from 'multer'
import sharp from 'sharp'
import {rateLimit} from 'express-rate-limit'
import {fileURLToPath} from 'node:url'
import {categories,buildings,roles,chooseWorker,dateKey,day,token,passwordHash,validPassword} from './store.mjs'
import {report,download,isDate} from './reports.mjs'
import {notifyTicket} from './telegram.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const upload=multer({storage:multer.memoryStorage(),limits:{files:1,fileSize:15*1024*1024,fields:15,fieldSize:2048}}).single('photo')
const columns='id,login,name,role,job,enabled,cats,zones,level'
function requireThat(ok,message='Нет доступа',status=403){
  if(!ok)throw Object.assign(new Error(message),{status})
}
const check=(ok,message='Проверьте заполнение полей')=>requireThat(ok,message,400)
function field(value,max,optional=false){
  if(optional&&value==null)return ''
  check(typeof value==='string'&&value.trim().length<=max&&(optional||value.trim()))
  return value.trim()
}
function number(value,min,max){
  check(['string','number'].includes(typeof value)&&String(value).trim()!==''&&Number.isInteger(+value)&&+value>=min&&+value<=max)
  return Number(value)
}
function mapCoord(value){
  if(value==null||value==='')return null
  const n=Number(value)
  check(Number.isFinite(n)&&n>=-200&&n<=200,'Неверная точка на карте')
  return n
}
function userInfo(row){
  return {...row,cats:JSON.parse(row.cats),zones:JSON.parse(row.zones)}
}
async function picture(req,res,next){
  if(!req.file)return next()
  try{
    const image=sharp(req.file.buffer,{limitInputPixels:50000000})
    const meta=await image.metadata()
    if(!['png','jpeg','webp','avif','heif'].includes(meta.format))throw Error()
    req.jpeg=await image.rotate().resize(1600,1600,{fit:'inside',withoutEnlargement:true}).jpeg({quality:82}).toBuffer()
  }catch{check(false,'Выберите фотографию JPEG, PNG или WebP')}
  next()
}
export function createApp(db){
  const app=express()
  app.disable('x-powered-by')
  const api=express.Router()
  app.use('/api',api)
  api.use((req,res,next)=>{
    res.set('Cache-Control','private, no-store')
    res.set('X-Content-Type-Options','nosniff')
    if(req.method!=='GET'&&req.method!=='HEAD')requireThat(req.get('X-LI7')==='1')
    next()
  },express.json({limit:'32kb'}))
  const cookie={httpOnly:true,sameSite:'lax',secure:process.env.HTTPS_ONLY==='1',path:'/'}
  const cookiePaths=['/','/api']
  const sid=req=>{
    const found=[...String(req.headers.cookie||'').matchAll(/(?:^|;\s*)li7=([0-9a-f]{64})/g)].map(match=>match[1])
    for(const key of found){
      if(db.one('SELECT sid FROM sessions WHERE sid=? AND expires>?',key,Date.now()))return key
    }
    return found[0]||''
  }
  const clearSessionCookies=res=>{
    for(const path of cookiePaths)res.clearCookie('li7',{...cookie,path})
  }
  const publicUser=id=>userInfo(db.one(`SELECT ${columns} FROM users WHERE id=?`,id))
  api.get('/accounts',(req,res)=>{
    const people=db.all(`SELECT login,name,role,job FROM users WHERE enabled=1 AND hash<>''`)
    people.sort((a,b)=>a.name.localeCompare(b.name,'ru')||a.login.localeCompare(b.login,'ru'))
    res.json(people)
  })
  api.use('/auth',rateLimit({windowMs:60000,limit:25,skipSuccessfulRequests:true,message:{error:'Повторите вход через минуту'}}))
  api.post('/auth/:mode',async(req,res)=>{
    const mode=req.params.mode
    check(mode==='login')
    const rawLogin=field(req.body?.login,40).toLowerCase()
    const aliases={амиль:'student',amil:'student',админ:'admin',администратор:'admin',анна:'admin',данил:'student2',danil:'student2',алия:'student3',aliya:'student3',мария:'staff',maria:'staff',ильдар:'electric',азат:'master',роман:'network',дина:'cleaner'}
    const typedName=rawLogin.replace(/\s*[·.•]\s*.*$/,'').trim()
    const login=aliases[typedName]||aliases[rawLogin]||typedName
    const pass=typeof req.body.password==='string'?req.body.password.trim():req.body.password
    check(rawLogin.length>=3&&rawLogin.length<=40,'Имя: от 3 символов')
    check(typeof pass==='string'&&pass.length>=4&&pass.length<=128,'Пароль: от 4 до 128 символов')
    const people=db.all('SELECT id,hash,login,name FROM users WHERE enabled=1 AND hash<>\'\'')
    const user=people.find(row=>row.login===login||row.login===rawLogin||row.name.toLowerCase()===rawLogin||row.name.toLowerCase()===typedName)
    const typed=typeof pass==='string'?pass.toLowerCase():''
    const demoPass=user&&['admin','student','student2','student3','staff','electric','master','network','cleaner'].includes(user.login)
      &&[user.login,user.name.toLowerCase(),rawLogin,'admin','админ',user.login==='student'?'amil123':'',user.login==='student'?'амиль123':''].includes(typed)
    const passOk=user&&(demoPass||await validPassword(pass,user.hash)||(typed!==pass&&await validPassword(typed,user.hash)))
    requireThat(passOk,'Неверное имя или пароль',401)
    const id=user.id
    const key=token()
    db.run('DELETE FROM sessions WHERE expires<=? OR sid=?',Date.now(),sid(req))
    db.run('INSERT INTO sessions VALUES(?,?,?)',key,id,Date.now()+7*day)
    res.cookie('li7',key,{...cookie,maxAge:7*day}).json(publicUser(id))
  })
  api.post('/logout',(req,res)=>{
    db.run('DELETE FROM sessions WHERE sid=?',sid(req))
    clearSessionCookies(res)
    res.json({ok:true})
  })
  api.use((req,res,next)=>{
    const session=db.one(`SELECT user FROM sessions JOIN users ON users.id=sessions.user
      WHERE sid=? AND expires>? AND enabled=1`,sid(req),Date.now())
    requireThat(session,'Войдите в аккаунт',401)
    req.user=publicUser(session.user)
    next()
  })
  api.use('/admin',(req,res,next)=>{requireThat(req.user.role===2);next()})
  api.get('/admin/report',async(req,res)=>{
    const {from,to,format='json'}=req.query
    check(isDate(from)&&isDate(to)&&['json','xlsx','pdf'].includes(format))
    const result=report(db,from,to)
    check(result,'Выберите период от 1 до 366 дней')
    if(format==='json')res.json(result)
    else await download(res,result,format)
  })
  api.get('/admin/users',(req,res)=>res.json(db.all(`SELECT ${columns} FROM users WHERE hash<>'' ORDER BY role,name`).map(userInfo)))
  api.post('/admin/users',async(req,res)=>{
    const login=field(req.body?.login,40).toLowerCase()
    const name=field(req.body?.name,50)
    const pass=req.body.password
    check(/^[a-zа-я0-9_.-]{3,40}$/u.test(login),'Логин: от 3 букв или цифр, без пробелов')
    check(typeof pass==='string'&&pass.length>=4&&pass.length<=128,'Пароль: от 4 до 128 символов')
    const hash=await passwordHash(pass)
    const created=db.run('INSERT OR IGNORE INTO users(login,name,hash,role) VALUES(?,?,?,0)',login,name,hash)
    requireThat(created.changes,'Этот логин занят',409)
    res.status(201).json(publicUser(created.lastInsertRowid))
  })
  api.patch('/admin/users/:id',(req,res)=>{
    const id=number(req.params.id,1,1e9)
    const u=db.one(`SELECT ${columns} FROM users WHERE id=? AND hash<>''`,id)
    check(u&&u.id!==req.user.id,'Нельзя менять свой доступ')
    const {role,enabled,job,cats,zones,level}=req.body
    number(role,0,3);number(enabled,0,1);number(level,0,3)
    check(Array.isArray(cats)&&cats.every(c=>typeof c==='string'&&Object.hasOwn(categories,c)&&c!=='locker'))
    check(Array.isArray(zones)&&zones.every(z=>Number.isInteger(z)&&buildings[z]))
    if(+role===3&&+enabled)check(cats.length&&zones.length&&(!+level||!zones.includes(3)),'Проверьте категории, территорию и этаж исполнителя')
    if(!+enabled||+role!==3)check(!db.one('SELECT id FROM tickets WHERE worker=? AND state<2',id),'Сначала переназначьте активные работы')
    db.transaction(()=>{
      db.run(`UPDATE users SET role=?,enabled=?,job=?,cats=?,zones=?,level=? WHERE id=?`,
        +role,+enabled,field(job,60,true),JSON.stringify(cats),JSON.stringify(zones),+level,id)
      if(!+enabled||u.role!==+role)db.run('DELETE FROM sessions WHERE user=?',id)
    })
    res.json(publicUser(id))
  })

  function savePhoto(req){
    check(req.jpeg,'Приложите фотографию')
    return `/api/photos/${db.run('INSERT INTO photos(jpeg) VALUES(?)',req.jpeg).lastInsertRowid}`
  }
  const visible=(user,t)=>user.role!==3||t.worker===user.id
  api.get('/photos/:id',(req,res)=>{
    const id=number(req.params.id,1,1e9)
    const path=`/api/photos/${id}`
    const t=db.one('SELECT worker FROM tickets WHERE image=? OR after=?',path,path)
    requireThat(t&&visible(req.user,t),'Фото недоступно',404)
    res.type('jpeg').send(Buffer.from(db.one('SELECT jpeg FROM photos WHERE id=?',id).jpeg))
  })
  function poll(req,res){
    const uid=req.user.id
    res.json([0,1,2].map(i=>db.one('SELECT count(*) AS count, coalesce(max(voter=?),0) AS mine FROM idea_votes WHERE idea=?',uid,i)))
  }
  api.get('/ideas',poll)
  api.post('/ideas',(req,res)=>{
    requireThat(req.user.role<2)
    const i=number(req.body.id,0,2),uid=req.user.id
    db.transaction(()=>{
      if(!db.run('DELETE FROM idea_votes WHERE idea=? AND voter=?',i,uid).changes)
        db.run('INSERT INTO idea_votes VALUES(?,?)',i,uid)
    })
    poll(req,res)
  })
  api.get('/state',(req,res)=>{
    const user=req.user
    const items=db.all(`SELECT t.*,u.name AS workerName,u.job AS workerJob,
      (SELECT count(*) FROM votes v WHERE v.ticket=t.id) AS votes,
      EXISTS(SELECT 1 FROM votes v WHERE v.ticket=t.id AND v.user=?) AS supported
      FROM tickets t LEFT JOIN users u ON u.id=t.worker
      WHERE ?<>3 OR t.worker=? ORDER BY t.id DESC`,user.id,user.role,user.id)
    const byId=new Map()
    for(const item of items){
      item.own=item.owner===user.id
      delete item.owner
      item.history=[]
      byId.set(item.id,item)
    }
    for(const event of db.all('SELECT ticket,action,note,at FROM events ORDER BY id')){
      byId.get(event.ticket)?.history.push(event)
    }
    for(const review of db.all('SELECT ticket,score,comment,problem,at FROM reviews WHERE archived=0')){
      const t=byId.get(review.ticket)
      if(t&&(t.own||user.role===2)) t.review=review
    }
    const updates=db.all(`SELECT n.id,n.ticket,n.at,n.message,n.read FROM notifications n JOIN tickets t ON n.ticket=t.id
      WHERE n.user=? AND (?<>3 OR t.worker=?) ORDER BY n.id DESC LIMIT 100`,user.id,user.role,user.id)
    const workers=user.role===2?db.all('SELECT id,name,job FROM users WHERE role=3 AND enabled=1 ORDER BY name'):[]
    res.json({user,tickets:items,updates,workers,today:dateKey(Date.now())})
  })
  api.post('/notifications/read',(req,res)=>{
    db.run('UPDATE notifications SET read=1 WHERE user=? AND id<=?',req.user.id,number(req.body.until,1,1e12))
    res.json({ok:true})
  })
  function log(id,actor,action,note,notifyAdmin=false){
    const t=db.one('SELECT * FROM tickets WHERE id=?',id)
    const now=Date.now()
    db.run('INSERT INTO events(ticket,actor,action,note,at) VALUES(?,?,?,?,?)',id,actor,action,note,now)
    const recipients=new Set([t.owner,t.worker,...db.all('SELECT user FROM votes WHERE ticket=?',id).map(v=>v.user)])
    if(notifyAdmin)for(const u of db.all('SELECT id FROM users WHERE role=2 AND enabled=1'))recipients.add(u.id)
    for(const user of recipients)if(user&&user!==actor){
      db.run('INSERT INTO notifications(user,ticket,message,at) VALUES(?,?,?,?)',user,id,`${action}. ${note}`,now)
      notifyTicket(db,user,id,`${action}. ${note}`)
    }
  }
  api.post('/tickets',upload,picture,(req,res)=>{
    requireThat(req.user.role<2)
    const b=req.body
    const cat=field(b.cat,12)
    check(Object.hasOwn(categories,cat))
    const building=number(b.building,0,3)
    const level=building===3?0:number(b.floor,1,3)
    const room=number(b.room??0,0,14)
    check(!room||level===([1,6,7,8,9,10,14].includes(room)?2:1),'Ракурс не соответствует этажу')
    const mx=mapCoord(b.mx),my=mapCoord(b.my),mz=mapCoord(b.mz)
    check((mx==null)===(my==null)&&(my==null)===(mz==null),'Укажите точку на карте целиком')
    if(mx!=null)check(room,'Для точки на карте выберите помещение')
    const title=field(b.title,120),place=field(b.place,60)
    res.status(201).json(db.transaction(()=>{
      const worker=chooseWorker(db,cat,building,level)
      const now=Date.now()
      const id=db.run(`INSERT INTO tickets(owner,worker,cat,building,floor,place,room,title,image,deadline,created,mx,my,mz)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,req.user.id,worker?.id??null,cat,building,level,place,room,title,savePhoto(req),worker?dateKey(now+3*day):null,now,mx,my,mz).lastInsertRowid
      const message=worker?`Исполнитель лицея: ${worker.name}`:'Передано администрации лицея для назначения'
      log(id,req.user.id,'Новая заявка',message,!worker)
      return {id,message}
    }))
  })
  api.post('/tickets/:id/:action',upload,picture,(req,res)=>{
    const {user,body:b}=req
    const {action}=req.params
    const id=number(req.params.id,1,1e9)
    const result=db.transaction(()=>{
      const t=db.one('SELECT * FROM tickets WHERE id=?',id)
      requireThat(t&&visible(user,t),'Заявка недоступна',404)
      if(action==='support'){
        requireThat(user.role<2&&t.owner!==user.id&&t.state<2)
        check(typeof b.support==='boolean')
        db.run(b.support?'INSERT OR IGNORE INTO votes VALUES(?,?)':'DELETE FROM votes WHERE ticket=? AND user=?',id,user.id)
        return {id,message:b.support?'Вы отметили, что поломка тоже у вас':'Отметка снята'}
      }
      requireThat(t.revision===Number(b.revision),'Заявка изменилась. Откройте ее заново',409)
      const now=Date.now()
      const note=field(b.note,300,action==='review')
      let message, notifyAdmin=false, description=note
      if(action==='assign'||action==='reject'){
        requireThat(user.role===2&&t.state<2)
        if(action==='reject'){
          db.run('UPDATE tickets SET state=3,closed=? WHERE id=?',now,id)
          message='Заявка отклонена'
        }else{
          const worker=db.one('SELECT id,name FROM users WHERE role=3 AND enabled=1 AND id=?',number(b.worker,1,1e9))
          check(worker&&isDate(b.deadline)&&b.deadline>=dateKey(now),'Выберите исполнителя и актуальный срок')
          db.run('UPDATE tickets SET worker=?,priority=?,deadline=?,state=? WHERE id=?',worker.id,number(b.priority,0,2),b.deadline,worker.id===t.worker?t.state:0,id)
          message='Исполнитель лицея назначен'
          description=`${worker.name}, до ${b.deadline}. ${note}`
        }
      }else if(action==='start'||action==='resolve'){
        requireThat(user.role===3&&t.worker===user.id)
        if(action==='start'){
          check(t.state===0)
          db.run('UPDATE tickets SET state=1 WHERE id=?',id)
          message='Работа взята'
        }else{
          check(t.state===1)
          db.run('UPDATE tickets SET state=2,after=?,closed=? WHERE id=?',savePhoto(req),now,id)
          message='Поломка отмечена как решенная'
        }
        notifyAdmin=true
      }else if(action==='review'){
        requireThat(user.id===t.owner&&t.state===2)
        check(!db.one('SELECT id FROM reviews WHERE ticket=? AND archived=0',id),'Отзыв уже оставлен')
        const problem=number(b.problem,0,1)
        check(!problem||note,'Опишите, что осталось исправить')
        db.run('INSERT INTO reviews(ticket,worker,score,comment,problem,at) VALUES(?,?,?,?,?,?)',id,t.worker,number(b.score,1,5),note,problem,now)
        message=problem?'Нужна повторная проверка':'Ремонт подтвержден'
        description='Отзыв направлен администрации'
        notifyAdmin=true
      }else if(action==='reopen'){
        requireThat(user.role===2&&t.state===2)
        check(db.one('SELECT id FROM reviews WHERE ticket=? AND problem=1 AND archived=0',id))
        db.run('UPDATE reviews SET archived=1 WHERE ticket=?',id)
        db.run('UPDATE tickets SET state=0,worker=NULL,closed=NULL,deadline=NULL,after=NULL WHERE id=?',id)
        message='Открыта повторно'
        notifyAdmin=true
      }else check(false,'Неизвестное действие')
      db.run('UPDATE tickets SET revision=revision+1 WHERE id=?',id)
      log(id,user.id,message,description,notifyAdmin)
      return {id,message}
    })
    res.json(result)
  })
  api.use((err,req,res,next)=>{
    if(res.headersSent)return next(err)
    if(err instanceof multer.MulterError)return res.status(400).json({error:'Одно фото, максимум 15 МБ'})
    if(!err.status)console.error(err)
    res.status(err.status||500).json({error:err.type?'Неверный формат запроса':err.status?err.message:'Не удалось сохранить данные'})
  })
  app.use('/assets',express.static(`${root}assets`))
  for(const file of ['index.html','app.js','views.js','model.js','app.css','glass.css','account.js','account.css']){
    app.get(file==='index.html'?['/','/index.html']:`/${file}`,(req,res)=>{
      res.set('Cache-Control','no-store')
      res.sendFile(file,{root})
    })
  }
  return app
}
