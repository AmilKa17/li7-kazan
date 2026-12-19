import {homedir} from 'node:os'
import {join} from 'node:path'
import {createApp} from './api.mjs'
import {store,initialize,refreshDemoPasswords} from './store.mjs'

const dir=process.env.LI7_DATA_DIR||join(homedir(),'.li7-kazan')
const db=store(dir)
await initialize(db,dir,process.env.LI7_DEMO==='1')
if(process.env.LI7_DEMO==='1')await refreshDemoPasswords(db,dir)
const port=Number(process.env.PORT||8897)
const server=createApp(db).listen(port,process.env.HOST||'0.0.0.0',()=>{
  console.log(`ЛИ7: http://localhost:${port}/ | SQLite: ${dir}`)
})
for(const sig of ['SIGINT','SIGTERM']){
  process.once(sig,()=>server.close(()=>db.close()))
}
