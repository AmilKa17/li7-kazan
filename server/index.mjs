import {existsSync,readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createApp} from './api.mjs'
import {store,initialize,refreshDemoPasswords} from './store.mjs'
import {startTelegram} from './telegram.mjs'

function loadEnv(file){
  if(!existsSync(file))return
  for(const line of readFileSync(file,'utf8').split(/\r?\n/)){
    const match=line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/)
    if(!match||process.env[match[1]])continue
    let value=match[2].trim()
    if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1)
    process.env[match[1]]=value
  }
}
loadEnv(join(dirname(fileURLToPath(import.meta.url)),'..','.env'))

const dir=process.env.LI7_DATA_DIR||join(homedir(),'.li7-kazan')
const db=store(dir)
await initialize(db,dir,process.env.LI7_DEMO==='1')
if(process.env.LI7_DEMO==='1')await refreshDemoPasswords(db,dir)
const port=Number(process.env.PORT||8897)
const app=createApp(db)
const server=app.listen(port,process.env.HOST||'0.0.0.0',()=>{
  console.log(`ЛИ7: http://localhost:${port}/ | SQLite: ${dir}`)
})
const bot=startTelegram({db,app})
for(const sig of ['SIGINT','SIGTERM']){
  process.once(sig,()=>{
    bot.stop()
    server.close(()=>db.close())
  })
}
