import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {once} from 'node:events'
import {createApp} from '../server/api.mjs'
import {store,initialize} from '../server/store.mjs'

test('Почта: код после пароля, подтверждение и повторный вход',async t=>{
  process.env.LI7_MAIL_MOCK='1'
  const dir=mkdtempSync(join(tmpdir(),'li7-mail-'))
  const db=store(dir)
  await initialize(db,dir,true)
  const server=createApp(db).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    delete process.env.LI7_MAIL_MOCK
    delete globalThis.__li7LastMail
    server.close()
    await once(server,'close')
    db.close()
    rmSync(dir,{recursive:true,force:true})
  })
  const base=`http://127.0.0.1:${server.address().port}/api`
  const accounts=readFileSync(join(dir,'demo-accounts.txt'),'utf8')
  const password=accounts.match(/^student   (.+)$/m)[1]
  let cookie=''
  async function call(path,body,status=200){
    const headers={'X-LI7':'1',cookie}
    if(body){headers['Content-Type']='application/json';body=JSON.stringify(body)}
    const response=await fetch(base+path,{method:body?'POST':'GET',headers,body})
    if(response.status!==status)assert.fail(`${path}: ${response.status}, ожидалось ${status}: ${await response.text()}`)
    const set=response.headers.getSetCookie?.()||[]
    for(const item of set){
      const pair=item.split(';')[0]
      const name=pair.split('=')[0]
      cookie=cookie.split('; ').filter(part=>part&&!part.startsWith(name+'=')).concat(pair).join('; ')
    }
    return response.json()
  }
  const start=await call('/auth/login',{login:'student',password})
  assert.equal(start.needEmail,true)
  await call('/state',null,401)
  const sent=await call('/auth/email',{email:'student@example.com'})
  assert.equal(sent.needCode,true)
  assert.equal(globalThis.__li7LastMail.to,'student@example.com')
  await call('/auth/verify',{code:'000000'},400)
  const user=await call('/auth/verify',{code:globalThis.__li7LastMail.code})
  assert.equal(user.login,'student')
  assert.equal(user.email_verified,1)
  assert.equal((await call('/state')).user.email,'student@example.com')
  await call('/logout',{})
  cookie=''
  const again=await call('/auth/login',{login:'student',password})
  assert.equal(again.login,'student')
  assert.equal((await call('/state')).user.email_verified,1)
})
