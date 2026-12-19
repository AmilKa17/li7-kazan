import {DatabaseSync} from 'node:sqlite'
import {randomBytes, scrypt, timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {mkdirSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'

export const categories = {light:'Освещение',wifi:'Интернет',desk:'Мебель',leak:'Сантехника',clean:'Уборка',locker:'Другое'}
export const buildings = ['Интернат','Корпус А','Корпус Б','Территория']
export const roles = ['Ученик','Сотрудник','Администрация','Исполнитель']
export const states = ['Новая','В работе','Решена','Отклонена']
export const day = 86400000
export const dateKey = ms => new Date(ms+10800000).toISOString().slice(0,10)
export const token = () => randomBytes(32).toString('hex')
const derive = promisify(scrypt)
export async function passwordHash(password,salt=token()) {
  const key=await derive(password,salt,64,{N:32768,maxmem:64*1024*1024})
  return `${salt}:${key.toString('hex')}`
}
export async function validPassword(password,hash) {
  return timingSafeEqual(Buffer.from(await passwordHash(password,hash.split(':')[0])),Buffer.from(hash))
}

export function store(directory) {
  mkdirSync(directory,{recursive:true,mode:0o700})
  const db=new DatabaseSync(join(directory,'li7.sqlite'))
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL, name TEXT NOT NULL, hash TEXT NOT NULL,
      role INTEGER NOT NULL CHECK(role BETWEEN 0 AND 3), enabled INTEGER NOT NULL DEFAULT 1,
      job TEXT DEFAULT '', cats TEXT DEFAULT '[]', zones TEXT DEFAULT '[]', level INTEGER DEFAULT 0,
      email TEXT NOT NULL DEFAULT '', email_verified INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS mail_pending(
      sid TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users, email TEXT NOT NULL DEFAULT '',
      code_hash TEXT NOT NULL DEFAULT '', attempts INTEGER NOT NULL DEFAULT 0,
      sent INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions(
      sid TEXT PRIMARY KEY, user INTEGER REFERENCES users, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS photos(id INTEGER PRIMARY KEY, jpeg BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS tickets(
      id INTEGER PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users, worker INTEGER REFERENCES users,
      cat TEXT NOT NULL, building INTEGER NOT NULL, floor INTEGER NOT NULL, place TEXT NOT NULL,
      room INTEGER DEFAULT 0, title TEXT NOT NULL, image TEXT NOT NULL, after TEXT,
      state INTEGER DEFAULT 0 CHECK(state BETWEEN 0 AND 3), priority INTEGER DEFAULT 0,
      deadline TEXT, created INTEGER NOT NULL, closed INTEGER, revision INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS votes(
      ticket INTEGER REFERENCES tickets, user INTEGER REFERENCES users, PRIMARY KEY(ticket,user)
    );
    CREATE TABLE IF NOT EXISTS events(
      id INTEGER PRIMARY KEY, ticket INTEGER REFERENCES tickets, actor INTEGER REFERENCES users,
      action TEXT NOT NULL, note TEXT NOT NULL, at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS events_ticket ON events(ticket,id);
    CREATE TABLE IF NOT EXISTS notifications(
      id INTEGER PRIMARY KEY, user INTEGER REFERENCES users, ticket INTEGER REFERENCES tickets,
      message TEXT NOT NULL, at INTEGER NOT NULL, read INTEGER DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS inbox ON notifications(user,id);
    CREATE TABLE IF NOT EXISTS reviews(
      id INTEGER PRIMARY KEY, ticket INTEGER REFERENCES tickets, worker INTEGER REFERENCES users,
      score INTEGER CHECK(score BETWEEN 1 AND 5), comment TEXT NOT NULL, at INTEGER NOT NULL,
      problem INTEGER DEFAULT 0, archived INTEGER DEFAULT 0
    );
    CREATE UNIQUE INDEX IF NOT EXISTS active_review ON reviews(ticket) WHERE archived=0;
  `)
  const ticketCols=db.prepare('PRAGMA table_info(tickets)').all().map(col=>col.name)
  for(const col of ['mx','my','mz']){
    if(!ticketCols.includes(col)) db.exec(`ALTER TABLE tickets ADD COLUMN ${col} REAL`)
  }
  const userCols=db.prepare('PRAGMA table_info(users)').all().map(col=>col.name)
  if(!userCols.includes('email')) db.exec(`ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''`)
  if(!userCols.includes('email_verified')) db.exec(`ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0`)
  db.exec(`CREATE TABLE IF NOT EXISTS mail_pending(
    sid TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users, email TEXT NOT NULL DEFAULT '',
    code_hash TEXT NOT NULL DEFAULT '', attempts INTEGER NOT NULL DEFAULT 0,
    sent INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL
  )`)
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email) WHERE email<>''`)
  return {
    run:(sql,...args)=>db.prepare(sql).run(...args),
    one:(sql,...args)=>db.prepare(sql).get(...args),
    all:(sql,...args)=>db.prepare(sql).all(...args),
    transaction(fn){
      db.exec('BEGIN IMMEDIATE')
      try {const result=fn();db.exec('COMMIT');return result}
      catch(err){db.exec('ROLLBACK');throw err}
    },
    close:()=>db.close()
  }
}

export function chooseWorker(db,cat,building,floor) {
  if(cat==='locker')return null
  return db.one(`SELECT u.id, u.name FROM users u
    WHERE role=3 AND enabled=1
    AND EXISTS(SELECT 1 FROM json_each(u.cats) WHERE value=?)
    AND EXISTS(SELECT 1 FROM json_each(u.zones) WHERE value=?)
    AND (level=0 OR level=?)
    ORDER BY (SELECT count(*) FROM tickets t WHERE t.worker=u.id AND t.state<2),u.id LIMIT 1`,
    cat,building,floor) ?? null
}

export async function initialize(db,dir,demo) {
  if(db.one('SELECT id FROM users LIMIT 1'))return
  const accounts=[
    ['admin','Анна',2,'Администратор'],
    ['student','Амиль',0],['student2','Данил',0],['student3','Алия',0],
    ['staff','Мария',1,'Преподаватель'],
    ['electric','Ильдар',3,'Электрик',['light'],[0]],
    ['master','Азат',3,'Мастер',['light','desk'],[1]],
    ['network','Роман',3,'Системный администратор',['wifi'],[0,1,2,3]],
    ['cleaner','Дина',3,'Уборка',['clean'],[0,1,2],2]
  ]
  const credentials=[],prepared=[]
  for(const [login,name,role,job='',cats=[],zones=[],level=0] of demo?accounts:accounts.slice(0,1)){
    const pass=login
    prepared.push([login,name,await passwordHash(pass),role,job,JSON.stringify(cats),JSON.stringify(zones),level])
    credentials.push(`${roles[role]} · ${name} ${job}\n${login}   ${pass}\n`)
  }
  db.transaction(()=>{
    for(const account of prepared) db.run(`INSERT INTO users(login,name,hash,role,job,cats,zones,level)
      VALUES(?,?,?,?,?,?,?,?)`,...account)
    if(demo)seed(db)
    writeFileSync(join(dir,'demo-accounts.txt'),credentials.join('\n'),{mode:0o600,flag:'wx'})
  })
}

export async function refreshDemoPasswords(db,dir){
  const accounts=['admin','student','student2','student3','staff','electric','master','network','cleaner']
  const credentials=[]
  for(const login of accounts){
    const user=db.one('SELECT id,name,role,job FROM users WHERE login=?',login)
    if(!user)continue
    db.run('UPDATE users SET hash=? WHERE id=?',await passwordHash(login),user.id)
    credentials.push(`${roles[user.role]} · ${user.name} ${user.job||''}\n${login}   ${login}\n`)
  }
  if(credentials.length)writeFileSync(join(dir,'demo-accounts.txt'),credentials.join('\n'),{mode:0o600})
}

function seed(db) {
  const now=Date.now()
  const samples=[
    ['light',0,2,'У кабинета 24','Не горит светильник',0,6,7,7],
    ['desk',1,3,'Кабинет 312','Сломана парта',1,7,0,3],
    ['wifi',2,1,'Холл','Пропадает Wi-Fi',0,8,4,11],
    ['leak',0,2,'Общая комната','Протечка на потолке',0,null,0,2],
    ['locker',1,2,'Шкафчики','Дверца шкафчика',3,null,10,1],
    ['clean',2,2,'Холл у классов','Разлита вода',1,9,7,4],
    ['light',1,2,'Коридор','Свет в коридоре',2,7,6,9],
    ['locker',1,3,'Кабинет 305','Треснуло стекло',0,null,0,5,'window']
  ]
  const past=[
    ['light',0,1,'Коридор','Заменить лампу',2,6,3,2],
    ['wifi',2,2,'Компьютерный класс','Нет соединения',2,8,9,3],
    ['desk',1,2,'Класс с ноутбуками','Крепление парты',2,7,8,1],
    ['clean',0,2,'Холл','Вода на полу',2,9,6,2]
  ]
  // Inactive, non-login voters keep the initial counters reproducible.
  for(let i=0;i<11;i++)db.run('INSERT INTO users(login,name,hash,role,enabled) VALUES(?,?,?,0,0)',`seed-${i}`,'Демо','')
  for(let i=0;i<24;i++){
    const [cat,building,floor,place,title,state,worker,room,votes,image=cat]=samples[i]||past[i%4]
    const id=47-i, owner=[1,6].includes(i)?2:i===3?5:3
    const closed=state>=2?now-(i<8?i*3600000:(i-7)*3*day):null
    const created=(closed||now)-(i+2)*3600000
    const deadline=worker?dateKey((closed||now)+(i===5?-1:2)*day):null
    db.run(`INSERT INTO tickets(id,owner,worker,cat,building,floor,room,place,title,image,state,deadline,created,closed,after)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,id,owner,worker,cat,building,floor,room,place,title,
      `assets/ticket-${image}.jpg`,state,deadline,created,closed,state===2?'assets/ticket-after.jpg':null)
    for(let v=0;v<votes;v++)db.run('INSERT INTO votes VALUES(?,?)',id,10+v)
    db.run('INSERT INTO events(ticket,actor,action,note,at) VALUES(?,?,?,?,?)',id,owner,'Создана',title,created)
    if(worker)db.run('INSERT INTO events(ticket,actor,action,note,at) VALUES(?,?,?,?,?)',id,1,'Назначена',db.one('SELECT name FROM users WHERE id=?',worker).name,created+1000)
    if(state)db.run('INSERT INTO events(ticket,actor,action,note,at) VALUES(?,?,?,?,?)',id,worker||1,states[state],
      state===3?'Такая заявка уже есть':state===1?'Работы начаты':'Работы выполнены',closed||created+2000)
    if(i>=8)db.run('INSERT INTO reviews(ticket,worker,score,comment,at) VALUES(?,?,?,?,?)',id,worker,4+i%2,'Проблема устранена',closed+1000)
  }
  db.run("INSERT INTO notifications(user,ticket,message,at) VALUES(2,46,'Мастер принял заявку в работу',?)",now)
}
