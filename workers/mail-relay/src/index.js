import {connect} from 'cloudflare:sockets'

const encoder=new TextEncoder()
const decoder=new TextDecoder()

function json(data,status=200){
  return Response.json(data,{status,headers:{'cache-control':'no-store'}})
}

function validEmail(value){
  return typeof value==='string'&&value.length<=80&&/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value)
}

function b64(value){
  const bytes=encoder.encode(value)
  let bin=''
  for(const byte of bytes)bin+=String.fromCharCode(byte)
  return btoa(bin)
}

function encodeHeader(value){
  return `=?UTF-8?B?${b64(value)}?=`
}

function sameSecret(left,right){
  if(!left||!right||left.length!==right.length)return false
  let diff=0
  for(let i=0;i<left.length;i++)diff|=left.charCodeAt(i)^right.charCodeAt(i)
  return diff===0
}

async function readReply(reader,state){
  while(true){
    const lines=state.buffer.split(/\r?\n/)
    if(state.buffer.includes('\n')){
      const complete=lines.slice(0,-1)
      const last=complete.at(-1)||''
      if(/^\d{3} /.test(last)){
        state.buffer=lines.at(-1)||''
        return {code:Number(last.slice(0,3)),text:complete.join('\n')}
      }
    }
    const {value,done}=await reader.read()
    if(done)throw Error('SMTP closed')
    state.buffer+=decoder.decode(value,{stream:true})
  }
}

async function command(writer,reader,state,line,ok){
  if(line!=null)await writer.write(encoder.encode(line+'\r\n'))
  const reply=await readReply(reader,state)
  if(!ok.includes(reply.code)){
    const err=Error(reply.text.trim()||'SMTP error')
    err.smtp=reply.code
    throw err
  }
  return reply
}

function dotStuff(value){
  return String(value).replace(/\r?\n/g,'\r\n').replace(/^\./gm,'..')
}

async function smtpSend(env,{to,subject,text,html}){
  const host=(env.SMTP_HOST||'').trim()
  const port=Number(env.SMTP_PORT||465)
  const user=(env.SMTP_USER||'').trim()
  const pass=String(env.SMTP_PASS||'').replace(/\s+/g,'')
  const from=(env.SMTP_FROM||'').trim()||`LI7 Kazan <${user}>`
  const fromAddr=(from.match(/<([^>]+)>/)||[])[1]||user
  if(!host||!user||!pass)throw Error('SMTP is not configured')
  const socket=connect({hostname:host,port},{secureTransport:port===465?'on':'starttls'})
  await socket.opened
  let active=socket
  const state={buffer:''}
  let reader=active.readable.getReader()
  let writer=active.writable.getWriter()
  try{
    await command(writer,reader,state,null,[220])
    await command(writer,reader,state,'EHLO li7-kazan',[250])
    if(port!==465){
      await command(writer,reader,state,'STARTTLS',[220])
      writer.releaseLock()
      reader.releaseLock()
      active=socket.startTls()
      state.buffer=''
      reader=active.readable.getReader()
      writer=active.writable.getWriter()
      await command(writer,reader,state,'EHLO li7-kazan',[250])
    }
    await command(writer,reader,state,'AUTH LOGIN',[334])
    await command(writer,reader,state,b64(user),[334])
    await command(writer,reader,state,b64(pass),[235])
    await command(writer,reader,state,`MAIL FROM:<${fromAddr}>`,[250])
    await command(writer,reader,state,`RCPT TO:<${to}>`,[250,251])
    await command(writer,reader,state,'DATA',[354])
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
      dotStuff(text),
      '--li7mail',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      dotStuff(html),
      '--li7mail--',
      '.'
    ].join('\r\n')
    await command(writer,reader,state,body,[250])
    await writer.write(encoder.encode('QUIT\r\n'))
  }finally{
    try{writer.releaseLock()}catch{}
    try{reader.releaseLock()}catch{}
    try{await active.close()}catch{}
  }
}

export default {
  async fetch(req,env){
    const url=new URL(req.url)
    if(req.method==='GET'&&url.pathname==='/health')return json({ok:true})
    if(req.method!=='POST'||url.pathname!=='/send')return json({error:'not found'},404)
    const auth=req.headers.get('authorization')||''
    const token=auth.startsWith('Bearer ')?auth.slice(7):''
    if(!sameSecret(token,env.MAIL_RELAY_SECRET||''))return json({error:'unauthorized'},401)
    let payload
    try{payload=await req.json()}catch{return json({error:'bad json'},400)}
    const to=String(payload?.to||'').trim().toLowerCase()
    const subject=String(payload?.subject||'').trim()
    const text=String(payload?.text||'')
    const html=String(payload?.html||'')
    if(!validEmail(to)||!subject||subject.length>180||!text||text.length>4000||html.length>8000){
      return json({error:'bad mail'},400)
    }
    try{
      await smtpSend(env,{to,subject,text,html})
      return json({ok:true})
    }catch(err){
      const smtp=err&&err.smtp
      return json({error:'send failed',smtp:smtp||0},502)
    }
  },
  async queue(batch,env){
    for(const message of batch.messages){
      let payload=message.body
      if(typeof payload==='string'){
        try{payload=JSON.parse(payload)}catch{payload=null}
      }
      const id=String(payload?.id||'')
      const to=String(payload?.to||'').trim().toLowerCase()
      const subject=String(payload?.subject||'').trim()
      const text=String(payload?.text||'')
      const html=String(payload?.html||'')
      try{
        if(!id||!validEmail(to)||!subject||!text)throw Error('bad mail')
        await smtpSend(env,{to,subject,text,html})
        await env.LI7_MAIL.put(id,'ok',{expirationTtl:120})
        message.ack()
      }catch{
        if(id)await env.LI7_MAIL.put(id,'fail',{expirationTtl:120})
        message.ack()
      }
    }
  }
}
