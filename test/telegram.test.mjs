import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {once} from 'node:events'
import {createApp} from '../server/api.mjs'
import {store,initialize} from '../server/store.mjs'
import {handleUpdate} from '../server/telegram.mjs'

test('Telegram: вход, общая база заявок и сайт',async t=>{
  process.env.TELEGRAM_BOT_TOKEN='1:test-token'
  process.env.LI7_PUBLIC_URL='https://li7-kazan.onrender.com'
  const sent=[]
  const original=globalThis.fetch
  globalThis.fetch=async(url,options={})=>{
    const href=String(url)
    if(href.includes('/getFile'))return Response.json({ok:true,result:{file_path:'photos/file_1.jpg',file_size:1200}})
    if(href.includes('/file/bot'))return new Response(readFileSync(new URL('../assets/ticket-light.jpg',import.meta.url)))
    if(href.includes('api.telegram.org')){
      const method=href.split('/').at(-1)
      const body=Object.fromEntries(options.body||[])
      sent.push({method,...body})
      return Response.json({ok:true,result:{message_id:sent.length,username:'li7_test_bot'}})
    }
    return original(url,options)
  }
  const dir=mkdtempSync(join(tmpdir(),'li7-tg-'))
  const db=store(dir)
  await initialize(db,dir,true)
  const server=createApp(db).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    globalThis.fetch=original
    delete process.env.TELEGRAM_BOT_TOKEN
    server.close()
    await once(server,'close')
    db.close()
    rmSync(dir,{recursive:true,force:true})
  })
  const chat=9001
  const say=async(text,photo=null)=>handleUpdate(db,{update_id:sent.length+1,message:{chat:{type:'private',id:chat},from:{id:chat},text,caption:photo?text:undefined,photo}})
  await say('/start')
  await say('student')
  await say('student')
  assert.equal(db.one('SELECT telegram FROM users WHERE login=?', 'student').telegram,String(chat))
  const photo=[{file_id:'abc',width:800,height:600,file_size:1200}]
  await say('Создать заявку')
  await handleUpdate(db,{update_id:20,message:{chat:{type:'private',id:chat},from:{id:chat},caption:'Не горит лампа',photo}})
  await say('Интернат · 2 этаж')
  await say('Кабинет 24')
  await say('Отправить заявку')
  const ticket=db.one('SELECT * FROM tickets WHERE title=?', 'Не горит лампа')
  assert.ok(ticket)
  assert.equal(ticket.owner,2)
  assert.match(ticket.image,/^\/api\/photos\//)
  const base=`http://127.0.0.1:${server.address().port}/api`
  const login=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-LI7':'1'},body:JSON.stringify({login:'admin',password:'admin'})})
  const cookie=login.headers.get('set-cookie').split(';')[0]
  const state=await (await fetch(base+'/state',{headers:{cookie,'X-LI7':'1'}})).json()
  assert.ok(state.tickets.some(item=>item.id===ticket.id&&item.title==='Не горит лампа'))
  await say('/ticket_'+ticket.id)
  assert.ok(sent.some(item=>String(item.text||'').includes('https://li7-kazan.onrender.com')||String(item.reply_markup||'').includes('li7-kazan.onrender.com')))
})
