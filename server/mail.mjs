import tls from 'node:tls'
import {randomInt} from 'node:crypto'

function relayReady(){
  return Boolean(process.env.MAIL_RELAY_URL?.trim()&&process.env.MAIL_RELAY_SECRET?.trim())
}

export function mailReady(){
  if(process.env.LI7_MAIL_MOCK==='1')return true
  if(relayReady())return true
  return Boolean(process.env.SMTP_HOST?.trim()&&process.env.SMTP_USER?.trim()&&process.env.SMTP_PASS?.trim())
}

export function makeCode(){
  return String(randomInt(100000,1000000))
}

export function maskEmail(email){
  const [name,domain]=String(email).toLowerCase().split('@')
  if(!name||!domain)return ''
  return `${name.slice(0,1)}***@${domain}`
}

export function validEmail(value){
  return typeof value==='string'&&value.length<=80&&/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value)
}

function encodeHeader(value){
  return `=?UTF-8?B?${Buffer.from(value).toString('base64')}?=`
}

function readReply(socket){
  return new Promise((resolve,reject)=>{
    let buffer=''
    const onData=chunk=>{
      buffer+=chunk.toString('utf8')
      const lines=buffer.split(/\r?\n/).filter(Boolean)
      if(!lines.length)return
      const last=lines.at(-1)
      if(/^\d{3} /.test(last)){
        socket.off('data',onData)
        socket.off('error',onError)
        resolve({code:Number(last.slice(0,3)),text:buffer})
      }
    }
    const onError=err=>{
      socket.off('data',onData)
      reject(err)
    }
    socket.on('data',onData)
    socket.once('error',onError)
  })
}

async function command(socket,line,ok){
  if(line!=null)socket.write(line+'\r\n')
  const reply=await readReply(socket)
  if(!ok.includes(reply.code)){
    const err=Error(reply.text.trim()||'SMTP error')
    err.smtp=reply.code
    throw err
  }
  return reply
}

async function relaySend({to,subject,text,html}){
  const url=process.env.MAIL_RELAY_URL.trim()
  const secret=process.env.MAIL_RELAY_SECRET.trim()
  const response=await fetch(url,{
    method:'POST',
    headers:{
      'content-type':'application/json',
      accept:'application/json',
      'user-agent':'Mozilla/5.0 LI7-Kazan',
      authorization:`Bearer ${secret}`
    },
    body:JSON.stringify({to,subject,text,html})
  })
  if(!response.ok){
    const detail=(await response.text()).replace(/\s+/g,' ').slice(0,180)
    throw Error(`relay ${response.status} ${detail}`)
  }
}

async function smtpSend({to,subject,text,html}){
  const host=process.env.SMTP_HOST.trim()
  const port=Number(process.env.SMTP_PORT||465)
  const user=process.env.SMTP_USER.trim()
  const pass=process.env.SMTP_PASS.replace(/\s+/g,'')
  const from=process.env.SMTP_FROM?.trim()||`ЛИ7 Казань <${user}>`
  const fromAddr=(from.match(/<([^>]+)>/)||[])[1]||user
  const socket=tls.connect({host,port,servername:host})
  socket.setTimeout(20000,()=>socket.destroy(Error('SMTP timeout')))
  try{
    await new Promise((resolve,reject)=>{
      socket.once('secureConnect',resolve)
      socket.once('error',reject)
    })
    await command(socket,null,[220])
    await command(socket,'EHLO li7-kazan',[250])
    await command(socket,'AUTH LOGIN',[334])
    await command(socket,Buffer.from(user).toString('base64'),[334])
    await command(socket,Buffer.from(pass).toString('base64'),[235])
    await command(socket,`MAIL FROM:<${fromAddr}>`,[250])
    await command(socket,`RCPT TO:<${to}>`,[250,251])
    await command(socket,'DATA',[354])
    const body=[
      `From: ${encodeHeader(from.replace(/<[^>]+>/,'').trim()||'LI7')} <${fromAddr}>`,
      `To: ${to}`,
      `Subject: ${encodeHeader(subject)}`,
      'MIME-Version: 1.0',
      'Content-Type: multipart/alternative; boundary="li7mail"',
      '',
      '--li7mail',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      text,
      '--li7mail',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      html,
      '--li7mail--',
      '.'
    ].join('\r\n')
    await command(socket,body,[250])
    socket.write('QUIT\r\n')
  }finally{
    socket.end()
  }
}

export async function sendVerifyMail({to,name,code}){
  const subject=`Код входа в ЛИ7 Казань: ${code}`
  const text=`Здравствуйте, ${name}!\n\nКод подтверждения почты: ${code}\nКод действует 10 минут.\n\nЕсли это были не вы, просто пропустите письмо.\n`
  const html=`<div style="font-family:Arial,sans-serif;max-width:560px;line-height:1.5;color:#1a1a1a">
    <h2 style="margin:0 0 12px">ЛИ7 Казань</h2>
    <p>Здравствуйте, ${name.replace(/[<>&]/g,'')}!</p>
    <p>Код подтверждения почты:</p>
    <p style="font-size:28px;letter-spacing:6px;font-weight:700;margin:16px 0">${code}</p>
    <p style="color:#667085;font-size:13px">Код действует 10 минут. Если это были не вы, пропустите письмо.</p>
  </div>`
  if(process.env.LI7_MAIL_MOCK==='1'){
    globalThis.__li7LastMail={to,subject,text,code,at:Date.now()}
    return
  }
  if(!mailReady())throw Object.assign(Error('Почта на сервере не настроена'),{status:502})
  try{
    if(relayReady())await relaySend({to,subject,text,html})
    else await smtpSend({to,subject,text,html})
  }catch(err){
    const msg=String(err.message||'')
    if(err.smtp===535||/auth|credential|password/i.test(msg)){
      throw Object.assign(Error('Яндекс отклонил пароль почты. Нужен пароль приложения'),{status:502})
    }
    console.error('[mail]',err)
    throw Object.assign(Error('Не удалось отправить код на почту'),{status:502})
  }
}
