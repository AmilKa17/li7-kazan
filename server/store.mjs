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
export const DEMO_PASSWORD = 'admin'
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
    const pass=DEMO_PASSWORD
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
    db.run('UPDATE users SET hash=? WHERE id=?',await passwordHash(DEMO_PASSWORD),user.id)
    credentials.push(`${roles[user.role]} · ${user.name} ${user.job||''}\n${login}   ${DEMO_PASSWORD}\n`)
  }
  if(credentials.length)writeFileSync(join(dir,'demo-accounts.txt'),credentials.join('\n'),{mode:0o600})
}

const demoTickets=[
  ['light',0,2,'У кабинета 24','Не горит светильник',0,6,7,7,2],
  ['desk',1,3,'Кабинет 312','Сломана парта',1,7,0,3,3],
  ['wifi',2,1,'Холл','Пропадает Wi-Fi',0,8,4,11,4],
  ['leak',0,2,'Общая комната','Протечка на потолке',0,null,0,2,5],
  ['locker',1,2,'Шкафчики','Дверца шкафчика',3,null,10,1,2],
  ['clean',2,2,'Холл у классов','Разлита вода',1,9,7,4,3],
  ['light',1,2,'Коридор','Свет в коридоре',2,7,6,9,4],
  ['locker',1,3,'Кабинет 305','Треснуло стекло',0,null,0,5,2,'window'],
  ['light',0,1,'Коридор интерната','Мигает лампа у лестницы',0,6,3,5,3],
  ['light',0,3,'Спальня 12','Не включается ночник',1,6,12,2,4],
  ['light',1,1,'Кабинет 108','Перегорела лампа над доской',2,7,8,4,2],
  ['light',2,2,'Коридор корпуса Б','Темно у запасного выхода',0,null,0,6,5],
  ['light',3,1,'Спортплощадка','Не горит фонарь у ворот',1,null,0,3,3],
  ['wifi',0,2,'Читальный зал','Нет сети в читальном зале',0,8,0,8,2],
  ['wifi',1,2,'Кабинет 214','Wi-Fi обрывается на уроке',1,8,14,4,4],
  ['wifi',1,3,'Кабинет 318','Не открывается учебный портал',2,8,18,3,3],
  ['wifi',2,3,'Компьютерный класс','Нет интернета на 6 компьютерах',0,8,9,7,5],
  ['wifi',3,1,'Двор','Сеть не ловит у главного входа',3,8,0,1,2],
  ['desk',0,2,'Комната отдыха','Шатается стул',0,null,0,2,3],
  ['desk',1,1,'Кабинет 101','Отходит крышка парты',1,7,1,4,4],
  ['desk',1,2,'Кабинет 206','Сломан замок шкафа',2,7,6,2,2],
  ['desk',2,1,'Кабинет 401','Треснула столешница',0,null,0,5,5],
  ['desk',0,3,'Спальня 8','Скрипит кровать',1,null,8,1,3],
  ['leak',0,1,'Санузел интерната','Капает кран',0,null,0,6,2],
  ['leak',1,2,'Санузел 2 этажа','Засор раковины',1,null,0,3,4],
  ['leak',1,3,'Кабинет 301','Мокрое пятно на стене',2,null,1,2,3],
  ['leak',2,1,'Столовая','Течет труба у мойки',0,null,0,9,5],
  ['leak',0,2,'Душевая','Нет горячей воды',1,null,0,4,2],
  ['clean',0,1,'Холл интерната','Грязный пол после дождя',0,9,0,3,3],
  ['clean',1,2,'Коридор 2 этажа','Мусор у кабинета 220',1,9,20,2,4],
  ['clean',1,3,'Кабинет 310','Пыль на подоконниках',2,9,10,1,2],
  ['clean',2,2,'Раздевалка','Запах в раздевалке',0,9,0,5,5],
  ['clean',3,1,'Крыльцо','Листья у входа',2,9,0,2,3],
  ['locker',0,2,'Шкафчики интерната','Не закрывается шкафчик 17',0,null,17,4,2],
  ['locker',1,1,'Гардероб','Сломан крючок',1,null,0,1,4],
  ['locker',1,2,'Кабинет 201','Не работает розетка',0,null,1,6,3],
  ['locker',2,3,'Актовый зал','Не открывается окно',2,null,0,2,5,'window'],
  ['locker',3,1,'Остановка','Сломана скамейка',0,null,0,3,2],
  ['light',1,3,'Кабинет 307','Не горит свет над рядом',0,7,7,8,4],
  ['desk',1,3,'Кабинет 320','Оторвалась ножка стула',0,7,20,3,2],
  ['wifi',0,3,'Этаж спален','Слабый сигнал вечером',1,8,0,5,3],
  ['clean',0,3,'Коридор спален','Разлит чай',0,9,0,2,4],
  ['leak',1,1,'Санузел 1 этажа','Не смывает унитаз',0,null,0,7,5],
  ['light',0,2,'Медкабинет','Перегорела лампа',2,6,0,3,2],
  ['desk',2,2,'Кабинет 415','Шатается парта у окна',2,null,15,1,3],
  ['wifi',1,1,'Библиотека','Пропадает интернет',2,8,0,4,4],
  ['clean',1,1,'Столовая корпуса А','Липкий пол у раздачи',1,9,0,6,5],
  ['locker',0,1,'Пост охраны','Не работает домофон',0,null,0,2,2]
]

function insertDemoTicket(db,sample,index,now){
  const [cat,building,floor,place,title,state,worker,room,votes,owner,image=cat]=sample
  if(db.one('SELECT id FROM tickets WHERE title=?',title))return
  const closed=state>=2?now-(index%9+1)*day:null
  const created=(closed||now)-(index+2)*3600000
  const deadline=worker||state<2?dateKey((closed||now)+(index%5===0?-1:2)*day):null
  const inserted=db.run(`INSERT INTO tickets(owner,worker,cat,building,floor,room,place,title,image,state,deadline,created,closed,after)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,owner,worker,cat,building,floor,room,place,title,
    `assets/ticket-${image}.jpg`,state,deadline,created,closed,state===2?'assets/ticket-after.jpg':null)
  const id=inserted.lastInsertRowid
  for(let v=0;v<Math.min(votes,11);v++)db.run('INSERT OR IGNORE INTO votes VALUES(?,?)',id,10+v)
  db.run('INSERT INTO events(ticket,actor,action,note,at) VALUES(?,?,?,?,?)',id,owner,'Создана',title,created)
  if(worker)db.run('INSERT INTO events(ticket,actor,action,note,at) VALUES(?,?,?,?,?)',id,1,'Назначена',db.one('SELECT name FROM users WHERE id=?',worker).name,created+1000)
  if(state)db.run('INSERT INTO events(ticket,actor,action,note,at) VALUES(?,?,?,?,?)',id,worker||1,states[state],
    state===3?'Такая заявка уже есть':state===1?'Работы начаты':'Работы выполнены',closed||created+2000)
  if(state===2)db.run('INSERT INTO reviews(ticket,worker,score,comment,at) VALUES(?,?,?,?,?)',id,worker,4+index%2,'Проблема устранена',(closed||now)+1000)
}

function seed(db) {
  const now=Date.now()
  for(let i=0;i<11;i++)db.run('INSERT INTO users(login,name,hash,role,enabled) VALUES(?,?,?,0,0)',`seed-${i}`,'Демо','')
  demoTickets.forEach((sample,index)=>insertDemoTicket(db,sample,index,now))
  const assigned=db.one('SELECT id FROM tickets WHERE title=?', 'Сломана парта')
  if(assigned)db.run("INSERT INTO notifications(user,ticket,message,at) VALUES(2,?,'Мастер принял заявку в работу',?)",assigned.id,now)
}

export function ensureDemoTickets(db){
  if(!db.one('SELECT id FROM users WHERE login=?', 'student'))return
  if(!db.one('SELECT id FROM users WHERE login=?', 'seed-0')){
    for(let i=0;i<11;i++)db.run('INSERT OR IGNORE INTO users(login,name,hash,role,enabled) VALUES(?,?,?,0,0)',`seed-${i}`,'Демо','')
  }
  const now=Date.now()
  db.transaction(()=>{
    demoTickets.forEach((sample,index)=>insertDemoTicket(db,sample,index,now))
  })
}
