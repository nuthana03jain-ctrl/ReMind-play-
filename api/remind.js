import {makeServer} from '../server/main.js'
import {supabase} from '../server/database.js'

let handle
export default function handler(req,res){
  if(!handle){
    const origin=process.env.APP_ORIGIN||'https://remind-play.vercel.app'
    if(!origin.startsWith('https://')||new URL(origin).origin!==origin)
      throw Error('Set APP_ORIGIN to the production HTTPS origin')
    const db=supabase(process.env)
    // One session per organiser. Only a hash is kept in private storage.
    db.organiserSession=(value,id)=>db.resources('organiser-session-'+(id==='owner'?process.env.ADMIN_USER_ID.trim():id),value)
    handle=makeServer(db,origin).listeners('request')[0]
  }
  // Vercel can pass the internal function URL instead of the public path.
  const url=new URL(req.url,'https://localhost')
  if(url.pathname==='/api/remind'){
    const route=url.searchParams.get('route')
    if(!/^(admin(\/(login|dashboard|preview-[1-6]-[12]\.mp4)?)?|api\/(admin\/)?[a-zA-Z]+|videos\/week-[1-6]-[12]\.mp4)$/.test(route)){
      res.writeHead(404)
      return res.end()
    }
    req.url='/remind/play/'+route
  }
  return handle(req,res)
}
