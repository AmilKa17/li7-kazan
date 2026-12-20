import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {once} from 'node:events'
import {createApp} from '../server/api.mjs'
import {store,initialize,dateKey,day,chooseWorker} from '../server/store.mjs'

test('SQLite: разные устройства, распределение, ремонт, отзыв и отчеты',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'li7-test-'))
  let db=store(dir)
  await initialize(db,dir,true)
  const server=createApp(db).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    server.close()
    await once(server,'close')
    db.close()
    rmSync(dir,{recursive:true,force:true})
  })
  const base=`http://127.0.0.1:${server.address().port}/api`
  const accounts=readFileSync(join(dir,'demo-accounts.txt'),'utf8')
  async function client(login){
    let cookie=''
    async function call(path,body,status=200,method=body?'POST':'GET'){
      const headers={'X-LI7':'1',cookie}
      if(body&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body)}
      const response=await fetch(base+path,{method,headers,body})
      if(response.status!==status)assert.fail(`${path}: ${response.status}, ожидалось ${status}: ${await response.text()}`)
      if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
      if(response.headers.get('content-type')?.includes('json'))return response.json()
      return Buffer.from(await response.arrayBuffer())
    }
    if(login)await call('/auth/login',{login,password:accounts.match(new RegExp('^'+login+'   (.+)$','m'))[1]})
    return call
  }
  const file=new Blob([readFileSync(new URL('../assets/ticket-light.jpg',import.meta.url))],{type:'image/jpeg'})
  function withPhoto(fields){
    const form=new FormData()
    for(const [k,v] of Object.entries(fields))form.append(k,v)
    form.append('photo',file,'test.jpg')
    return form
  }
  const guest=await client()
  const people=await guest('/accounts')
  assert.ok(people.some(person=>person.login==='student'&&person.name==='Амиль'))
  assert.equal(people.some(person=>'hash' in person||'password' in person),false)
  const a=await client('admin'), student=await client(), second=await client('student2')
  const worker=await client('electric'), master=await client('master')
  await student('/state',null,401)
  await student('/auth/register',{login:'student4',name:'Ученик',password:'temporary-test-pass',role:2},400)
  await second('/admin/users',{login:'student4',name:'Ученик',password:'temporary-test-pass'},403)
  const signed=await a('/admin/users',{login:'student4',name:'Ученик',password:'temporary-test-pass'},201)
  assert.equal(signed.role,0)
  await student('/auth/login',{login:'student4',password:'temporary-test-pass'})
  assert.equal((await student('/state')).user.role,0)
  const staff=await client('staff')
  assert.equal((await student('/ideas',{id:1}))[1].count,1)
  assert.equal((await staff('/ideas',{id:1}))[1].count,2)
  assert.equal((await student('/ideas',{id:1}))[1].count,1)
  await worker('/ideas',{id:0},403)
  await staff('/ideas',{id:3},400)
  const seeded=(await a('/state')).tickets
  assert.equal(seeded.length,39)
  assert.equal(new Set(seeded.filter(t=>t.image?.includes('ticket-case')).map(t=>t.image)).size,15)
  const fields={title:'Лампа',place:'Лестница',cat:'light',building:0,floor:2,room:1,mx:0.66,my:4.81,mz:-0.35}
  await student('/tickets',fields,400)
  const {id}=await student('/tickets',withPhoto(fields),201)
  const ticket=async(c,key=id)=>(await c('/state')).tickets.find(v=>v.id===key)
  const initial=await ticket(student)
  assert.equal(initial.workerName,'Ильдар')
  assert.equal(initial.mx,0.66)
  assert.equal(initial.my,4.81)
  assert.equal(initial.mz,-0.35)
  assert.equal(await ticket(master),undefined)
  const path=`/tickets/${id}/`
  await master(initial.image.slice(4),null,404)
  assert.ok((await worker(initial.image.slice(4))).length>1000)
  await second(path+'support',{support:true})
  await second(path+'support',{support:true})
  assert.equal((await ticket(student)).votes,1)
  await worker(path+'start',{revision:1,note:' '},400)
  await worker(path+'start',{revision:1,note:'Уже пришел'})
  await worker(path+'resolve',{revision:1,note:'Готово'},409)
  await worker(path+'resolve',{revision:2,note:'Готово'},400)
  await worker(path+'resolve',withPhoto({revision:2,note:'Заменено'}))
  assert.equal((await second('/state')).updates[0].ticket,id)
  await second(path+'review',{revision:3,score:5,problem:0},403)
  await student(path+'review',{revision:3,score:2,problem:1,note:'Все еще мигает'})
  assert.equal((await ticket(a)).review.score,2)
  await a(path+'reopen',{revision:4,note:'Повторно проверить'})
  assert.equal((await ticket(a)).worker,null)
  const manual=await student('/tickets',withPhoto({...fields,cat:'locker'}),201)
  assert.equal((await ticket(a,manual.id)).worker,null)
  const deadline=dateKey(Date.now()+day)
  await a(`/tickets/${manual.id}/assign`,{revision:1,worker:7,deadline,priority:2,note:'Осмотреть'})
  assert.equal((await ticket(master,manual.id)).priority,2)
  assert.equal(chooseWorker(db,'light',2,1),null)
  assert.equal(chooseWorker(db,'clean',2,1),null)
  assert.equal(chooseWorker(db,'clean',2,2).name,'Дина')
  const users=await a('/admin/users')
  const specialist=users.find(u=>u.login==='master')
  await a('/admin/users/7',{...specialist,zones:[0,1],cats:['light','desk']},200,'PATCH')
  assert.equal(chooseWorker(db,'light',0,2).name,'Ильдар')
  const qs=`?from=${dateKey(Date.now()-day)}&to=${deadline}`
  for(const format of ['json','pdf','xlsx'])await student(`/admin/report${qs}&format=${format}`,null,403)
  const report=await a('/admin/report'+qs)
  assert.ok(report.period.created>=2)
  assert.equal((await a('/admin/report'+qs+'&format=pdf')).subarray(0,4).toString(),'%PDF')
  assert.equal((await a('/admin/report'+qs+'&format=xlsx')).subarray(0,2).toString(),'PK')
  await student('/logout',{})
  await student('/state',null,401)
  db.close()
  db=store(dir)
  assert.equal(db.one('SELECT count(*) AS n FROM tickets').n,41)
  assert.equal(db.one('SELECT count(*) AS n FROM photos').n,3)
})
