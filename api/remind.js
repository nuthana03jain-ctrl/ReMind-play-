import {makeServer} from '../server/main.js'
import {supabase} from '../server/database.js'

let handle
export default function handler(req,res){
  if(!handle){
    const origin=process.env.APP_ORIGIN||'https://remind-play.vercel.app'
    if(!origin.startsWith('https://')||new URL(origin).origin!==origin)
      throw Error('Set APP_ORIGIN to the production HTTPS origin')
    const db=supabase(process.env)
    // One organiser device at a time. Only a hash is kept in private storage.
    db.organiserSession=value=>db.resources('organiser-session-'+process.env.ADMIN_USER_ID,value)
    handle=makeServer(db,origin).listeners('request')[0]
  }
  return handle(req,res)
}
